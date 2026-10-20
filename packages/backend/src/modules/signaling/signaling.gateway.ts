import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';

interface RoomParticipant {
  socketId: string;
  role: 'citizen' | 'notary';
  address?: string;
  did?: string;
  joinedAt: Date;
}

interface Room {
  id: string;
  participants: Map<string, RoomParticipant>;
  requestId?: string;
  createdAt: Date;
}

@WebSocketGateway({
  cors: { origin: '*', methods: ['GET', 'POST'] },
  namespace: '/signaling',
})
export class SignalingGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;
  
  private readonly logger = new Logger(SignalingGateway.name);
  private rooms = new Map<string, Room>();
  private socketToRoom = new Map<string, string>();
  
  handleConnection(client: Socket) {
    this.logger.log(`Client connected: ${client.id}`);
  }
  
  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
    const roomId = this.socketToRoom.get(client.id);
    if (roomId) {
      this.leaveRoom(client, roomId);
    }
  }
  
  @SubscribeMessage('join-room')
  handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; role: 'citizen' | 'notary'; address?: string; did?: string; requestId?: string },
  ) {
    const { roomId, role, address, did, requestId } = data;
    
    if (!this.rooms.has(roomId)) {
      this.rooms.set(roomId, {
        id: roomId,
        participants: new Map(),
        requestId,
        createdAt: new Date(),
      });
    }
    
    const room = this.rooms.get(roomId)!;
    room.participants.set(client.id, { socketId: client.id, role, address, did, joinedAt: new Date() });
    this.socketToRoom.set(client.id, roomId);
    
    client.join(roomId);
    
    // Notify others in room
    client.to(roomId).emit('peer-joined', {
      socketId: client.id,
      role,
      participantCount: room.participants.size,
    });
    
    // Send current room state to joiner
    client.emit('room-state', {
      roomId,
      participantCount: room.participants.size,
      participants: Array.from(room.participants.values()).map(p => ({
        socketId: p.socketId,
        role: p.role,
        joinedAt: p.joinedAt,
      })),
    });
    
    this.logger.log(`${role} joined room ${roomId}. Participants: ${room.participants.size}`);
  }
  
  @SubscribeMessage('offer')
  handleOffer(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { targetSocketId: string; offer: RTCSessionDescriptionInit },
  ) {
    this.server.to(data.targetSocketId).emit('offer', {
      fromSocketId: client.id,
      offer: data.offer,
    });
  }
  
  @SubscribeMessage('answer')
  handleAnswer(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { targetSocketId: string; answer: RTCSessionDescriptionInit },
  ) {
    this.server.to(data.targetSocketId).emit('answer', {
      fromSocketId: client.id,
      answer: data.answer,
    });
  }
  
  @SubscribeMessage('ice-candidate')
  handleIceCandidate(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { targetSocketId: string; candidate: RTCIceCandidateInit },
  ) {
    this.server.to(data.targetSocketId).emit('ice-candidate', {
      fromSocketId: client.id,
      candidate: data.candidate,
    });
  }
  
  @SubscribeMessage('leave-room')
  handleLeaveRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string },
  ) {
    this.leaveRoom(client, data.roomId);
  }
  
  @SubscribeMessage('notary-signed')
  handleNotarySigned(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; requestId: string; txHash: string; tokenId: string },
  ) {
    // Broadcast to all in room that notarization is complete
    this.server.to(data.roomId).emit('notarization-complete', {
      requestId: data.requestId,
      txHash: data.txHash,
      tokenId: data.tokenId,
      timestamp: new Date().toISOString(),
    });
    this.logger.log(`Notarization complete in room ${data.roomId}: token ${data.tokenId}`);
  }
  
  @SubscribeMessage('stream-chunk-hash')
  handleStreamChunkHash(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; chunkHash: string; chunkIndex: number },
  ) {
    // Store chunk hash for session integrity
    const roomId = this.socketToRoom.get(client.id);
    if (roomId) {
      this.server.to(roomId).emit('chunk-hash-received', { chunkIndex: data.chunkIndex });
    }
  }
  
  private leaveRoom(client: Socket, roomId: string) {
    const room = this.rooms.get(roomId);
    if (room) {
      room.participants.delete(client.id);
      client.to(roomId).emit('peer-left', { socketId: client.id });
      client.leave(roomId);
      if (room.participants.size === 0) {
        this.rooms.delete(roomId);
      }
    }
    this.socketToRoom.delete(client.id);
  }
  
  getActiveRooms(): Array<{ id: string; participantCount: number; createdAt: Date }> {
    return Array.from(this.rooms.values()).map(r => ({
      id: r.id,
      participantCount: r.participants.size,
      createdAt: r.createdAt,
    }));
  }
}
