'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { Mic, MicOff, Video, VideoOff, PhoneOff, Circle } from 'lucide-react';

interface VideoCallProps {
  roomId: string;
  role: 'citizen' | 'notary';
  userAddress?: string;
  userDid?: string;
  /** Access token (notary or citizen): the server takes the identity from it, never from the message */
  authToken?: string;
  onCallEnd?: () => void;
}

export function VideoCall({ roomId, role, userAddress, userDid, authToken, onCallEnd }: VideoCallProps) {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  // Recording chunks are uploaded to the server in order; it hashes, stores and chains them
  const chunkIndexRef = useRef(0);
  const uploadQueueRef = useRef<Promise<void>>(Promise.resolve());
  
  const [isConnected, setIsConnected] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [remoteSocketId, setRemoteSocketId] = useState<string | null>(null);
  const [sessionStatus, setSessionStatus] = useState<'waiting' | 'connected' | 'ended'>('waiting');
  const [callDuration, setCallDuration] = useState(0);
  const [mediaError, setMediaError] = useState('');
  
  const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3000';
  const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
  
  const createPeerConnection = useCallback((targetSocketId: string) => {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    peerConnectionRef.current = pc;
    
    // Add local stream tracks
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => {
        pc.addTrack(track, localStreamRef.current!);
      });
    }
    
    // ICE candidates
    pc.onicecandidate = (event) => {
      if (event.candidate && socketRef.current) {
        socketRef.current.emit('ice-candidate', { targetSocketId, candidate: event.candidate });
      }
    };
    
    // Remote stream
    pc.ontrack = (event) => {
      if (remoteVideoRef.current && event.streams[0]) {
        remoteVideoRef.current.srcObject = event.streams[0];
        setSessionStatus('connected');
        setIsConnected(true);
      }
    };
    
    return pc;
  }, []);
  
  useEffect(() => {
    let intervalId: NodeJS.Timeout;
    
    const init = async () => {
      // Get local media
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
        
        // Start recording for session integrity
        if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/webm')) {
          const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
          mediaRecorderRef.current = recorder;
          recorder.ondataavailable = (e) => {
            if (e.data.size === 0) return;
            const index = chunkIndexRef.current++;
            // Strictly sequential: the server rejects gaps and reordering
            uploadQueueRef.current = uploadQueueRef.current.then(async () => {
              const chunk = await e.data.arrayBuffer();
              await new Promise<void>((resolve) => {
                const socket = socketRef.current;
                if (!socket) return resolve();
                socket.timeout(15000).emit('stream-chunk', { chunkIndex: index, chunk }, (err: any, res: any) => {
                  if (err || !res?.ok) console.error('Recording chunk not accepted:', err || res?.error);
                  resolve();
                });
              });
            });
          };
          recorder.start(5000); // chunk every 5 seconds
          setIsRecording(true);
        }
      } catch (err) {
        console.error('Failed to get user media:', err);
        setMediaError('Cannot access the camera or microphone. Allow the browser to use them, and make sure no other app is using them.');
      }
      
      // Connect socket
      const socket = io(`${BACKEND_URL}/signaling`);
      socketRef.current = socket;
      
      socket.on('connect', () => {
        socket.emit('join-room', { roomId, role, address: userAddress, did: userDid, token: authToken });
      });
      
      socket.on('join-error', ({ reason }) => {
        setMediaError(`Could not join the session: ${reason}.`);
      });

      socket.on('room-state', (data) => {
        console.log('Room state:', data);
      });
      
      socket.on('peer-joined', async (data) => {
        setRemoteSocketId(data.socketId);
        // If we are the 'caller', initiate offer
        if (role === 'citizen') {
          const pc = createPeerConnection(data.socketId);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit('offer', { targetSocketId: data.socketId, offer });
        }
      });
      
      socket.on('offer', async ({ fromSocketId, offer }) => {
        setRemoteSocketId(fromSocketId);
        const pc = createPeerConnection(fromSocketId);
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('answer', { targetSocketId: fromSocketId, answer });
      });
      
      socket.on('answer', async ({ answer }) => {
        if (peerConnectionRef.current) {
          await peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(answer));
        }
      });
      
      socket.on('ice-candidate', async ({ candidate }) => {
        if (peerConnectionRef.current) {
          try {
            await peerConnectionRef.current.addIceCandidate(new RTCIceCandidate(candidate));
          } catch (e) { console.error('ICE error:', e); }
        }
      });
      
      socket.on('peer-left', () => {
        setSessionStatus('ended');
        setIsConnected(false);
        if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
      });
      
      socket.on('notarization-complete', (data) => {
        console.log('Notarization complete!', data);
      });
      
      // Call duration timer
      intervalId = setInterval(() => setCallDuration(d => d + 1), 1000);
    };
    
    init();
    
    return () => {
      clearInterval(intervalId);
      localStreamRef.current?.getTracks().forEach(t => t.stop());
      peerConnectionRef.current?.close();
      socketRef.current?.disconnect();
      mediaRecorderRef.current?.stop();
    };
  }, [roomId, role, userAddress, userDid, authToken, createPeerConnection, BACKEND_URL]);
  
  const toggleMute = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach(t => { t.enabled = isMuted; });
      setIsMuted(!isMuted);
    }
  };
  
  const toggleVideo = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach(t => { t.enabled = isVideoOff; });
      setIsVideoOff(!isVideoOff);
    }
  };
  
  const endCall = async () => {
    // Stop the recorder first so its final chunk is delivered before the socket closes
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    await Promise.race([uploadQueueRef.current, new Promise((r) => setTimeout(r, 4000))]);
    localStreamRef.current?.getTracks().forEach(t => t.stop());
    peerConnectionRef.current?.close();
    socketRef.current?.emit('leave-room', { roomId });
    socketRef.current?.disconnect();
    onCallEnd?.();
  };
  
  const formatDuration = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };
  
  const tile = 'relative aspect-video bg-slate-900 rounded-xl overflow-hidden border border-border-default';
  const label = 'absolute bottom-3 left-3 text-xs bg-black/65 px-3 py-1.5 rounded-lg text-white';
  const ctrl = 'p-3.5 rounded-full border transition-colors';

  return (
    <div className="relative w-full">
      {/* Video Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        {/* Remote Video */}
        <div className={tile}>
          <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
          {!isConnected && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/90 text-center px-4">
              <div className="w-14 h-14 rounded-full bg-slate-800 flex items-center justify-center mb-3">
                <Video size={24} className="text-slate-300" />
              </div>
              <p className="text-slate-200 font-medium">
                {sessionStatus === 'waiting'
                  ? (role === 'citizen' ? 'Waiting for the notary to join…' : 'Waiting for the citizen to join…')
                  : 'Call ended'}
              </p>
            </div>
          )}
          <div className={label}>{role === 'citizen' ? 'Notary' : 'Citizen'}</div>
          {isConnected && (
            <div className="absolute top-3 right-3 flex items-center gap-2 bg-black/65 px-3 py-1.5 rounded-lg">
              <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <span className="text-xs font-mono text-white">{formatDuration(callDuration)}</span>
            </div>
          )}
        </div>

        {/* Local Video */}
        <div className={tile}>
          <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover transform -scale-x-100" />
          {mediaError && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-900/90 text-center px-4">
              <p className="text-sm text-slate-200">{mediaError}</p>
            </div>
          )}
          <div className={label}>You</div>
          {isRecording && (
            <div className="absolute top-3 left-3 flex items-center gap-1.5 bg-red-600/90 px-2.5 py-1 rounded-md">
              <Circle size={8} className="fill-white text-white animate-pulse" />
              <span className="text-xs font-medium text-white">Session is being logged</span>
            </div>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-center gap-3 mt-5">
        <button
          onClick={toggleMute}
          title={isMuted ? 'Turn on microphone' : 'Mute microphone'}
          aria-label={isMuted ? 'Turn on microphone' : 'Mute microphone'}
          className={ctrl + ' ' + (isMuted ? 'bg-red-600 border-red-600 text-white hover:bg-red-700' : 'bg-primary-card border-border-default text-text-primary hover:bg-primary-bg')}
        >
          {isMuted ? <MicOff size={20} /> : <Mic size={20} />}
        </button>
        <button
          onClick={toggleVideo}
          title={isVideoOff ? 'Turn on camera' : 'Turn off camera'}
          aria-label={isVideoOff ? 'Turn on camera' : 'Turn off camera'}
          className={ctrl + ' ' + (isVideoOff ? 'bg-red-600 border-red-600 text-white hover:bg-red-700' : 'bg-primary-card border-border-default text-text-primary hover:bg-primary-bg')}
        >
          {isVideoOff ? <VideoOff size={20} /> : <Video size={20} />}
        </button>
        <button
          onClick={endCall}
          title="End call"
          aria-label="End call"
          className={ctrl + ' bg-red-600 border-red-600 text-white hover:bg-red-700'}
        >
          <PhoneOff size={20} />
        </button>
      </div>
    </div>
  );
}
