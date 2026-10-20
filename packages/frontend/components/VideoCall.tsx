'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { Mic, MicOff, Video, VideoOff, PhoneOff, Circle } from 'lucide-react';

interface VideoCallProps {
  roomId: string;
  role: 'citizen' | 'notary';
  userAddress?: string;
  userDid?: string;
  onSessionReady?: (sessionHash: string) => void;
  onCallEnd?: () => void;
}

export function VideoCall({ roomId, role, userAddress, userDid, onSessionReady, onCallEnd }: VideoCallProps) {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunkHashesRef = useRef<string[]>([]);
  
  const [isConnected, setIsConnected] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [remoteSocketId, setRemoteSocketId] = useState<string | null>(null);
  const [sessionStatus, setSessionStatus] = useState<'waiting' | 'connected' | 'ended'>('waiting');
  const [callDuration, setCallDuration] = useState(0);
  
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
          recorder.ondataavailable = async (e) => {
            if (e.data.size > 0) {
              const buffer = await e.data.arrayBuffer();
              const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
              const hashHex = Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
              chunkHashesRef.current.push(hashHex);
              socketRef.current?.emit('stream-chunk-hash', { roomId, chunkHash: hashHex, chunkIndex: chunkHashesRef.current.length - 1 });
            }
          };
          recorder.start(5000); // chunk every 5 seconds
          setIsRecording(true);
        }
      } catch (err) {
        console.error('Failed to get user media:', err);
      }
      
      // Connect socket
      const socket = io(`${BACKEND_URL}/signaling`);
      socketRef.current = socket;
      
      socket.on('connect', () => {
        socket.emit('join-room', { roomId, role, address: userAddress, did: userDid });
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
        // Compute final session hash
        const combined = chunkHashesRef.current.join('');
        if (combined && onSessionReady) {
          crypto.subtle.digest('SHA-256', new TextEncoder().encode(combined)).then(hashBuffer => {
            const hash = '0x' + Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
            onSessionReady(hash);
          });
        }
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
  }, [roomId, role, userAddress, userDid, createPeerConnection, onSessionReady, BACKEND_URL]);
  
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
  
  const endCall = () => {
    localStreamRef.current?.getTracks().forEach(t => t.stop());
    peerConnectionRef.current?.close();
    socketRef.current?.emit('leave-room', { roomId });
    socketRef.current?.disconnect();
    mediaRecorderRef.current?.stop();
    onCallEnd?.();
  };
  
  const formatDuration = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };
  
  return (
    <div className="relative w-full">
      {/* Video Grid */}
      <div className="grid grid-cols-2 gap-4 mb-4">
        {/* Remote Video */}
        <div className="relative aspect-video bg-slate-900 rounded-xl overflow-hidden border border-slate-700 shadow-lg">
          <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
          {!isConnected && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-primary-bg/80 backdrop-blur-sm">
              <div className="w-16 h-16 rounded-full bg-slate-800 flex items-center justify-center mb-3 animate-pulse">
                <Video size={28} className="text-slate-400" />
              </div>
              <p className="text-slate-300 font-medium">
                {sessionStatus === 'waiting' ? 'Waiting for other party...' : 'Call ended'}
              </p>
            </div>
          )}
          <div className="absolute bottom-3 left-3 text-xs bg-black/60 px-3 py-1.5 rounded-lg text-white backdrop-blur-md border border-white/10">
            {role === 'citizen' ? 'Notary Officer' : 'Citizen'}
          </div>
          {isConnected && (
            <div className="absolute top-3 right-3 flex items-center gap-2 bg-black/60 px-3 py-1.5 rounded-lg backdrop-blur-md border border-white/10">
              <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <span className="text-xs font-mono text-white">{formatDuration(callDuration)}</span>
            </div>
          )}
        </div>
        
        {/* Local Video */}
        <div className="relative aspect-video bg-slate-900 rounded-xl overflow-hidden border border-slate-700 shadow-lg">
          <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover transform -scale-x-100" />
          <div className="absolute bottom-3 left-3 text-xs bg-black/60 px-3 py-1.5 rounded-lg text-white backdrop-blur-md border border-white/10">
            You ({role})
          </div>
          {isRecording && (
            <div className="absolute top-3 left-3 flex items-center gap-1.5 bg-red-600/80 px-2 py-1 rounded-md backdrop-blur-md border border-red-500/50">
              <Circle size={8} className="fill-white text-white animate-pulse" />
              <span className="text-xs font-medium text-white">Recording Hash</span>
            </div>
          )}
        </div>
      </div>
      
      {/* Controls */}
      <div className="flex items-center justify-center gap-4 mt-6">
        <button onClick={toggleMute} className={`p-4 rounded-full border transition-all duration-300 shadow-lg ${
          isMuted ? 'bg-red-600 border-red-500 hover:bg-red-700' : 'bg-slate-800 border-slate-700 hover:bg-slate-700'
        }`}>
          {isMuted ? <MicOff size={22} className="text-white" /> : <Mic size={22} className="text-white" />}
        </button>
        <button onClick={toggleVideo} className={`p-4 rounded-full border transition-all duration-300 shadow-lg ${
          isVideoOff ? 'bg-red-600 border-red-500 hover:bg-red-700' : 'bg-slate-800 border-slate-700 hover:bg-slate-700'
        }`}>
          {isVideoOff ? <VideoOff size={22} className="text-white" /> : <Video size={22} className="text-white" />}
        </button>
        <button onClick={endCall} className="p-4 rounded-full bg-red-600 border border-red-500 hover:bg-red-700 transition-all duration-300 shadow-lg hover:shadow-red-500/20 hover:-translate-y-1">
          <PhoneOff size={22} className="text-white" />
        </button>
      </div>
    </div>
  );
}
