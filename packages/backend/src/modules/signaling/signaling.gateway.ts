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
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotarizationRequestEntity } from '../../entities/notarization-request.entity';
import { CasePartyEntity } from '../../entities/case.entity';
import { AuthService } from '../auth/auth.service';
import { Role, SessionService } from '../session/session.service';
import { allowedOrigins } from '../../config/security';

interface RoomParticipant {
  socketId: string;
  role: Role;
  address?: string;
  did?: string;
  notaryId?: string;
  joinedAt: Date;
}

interface Room {
  id: string;
  participants: Map<string, RoomParticipant>;
  requestId?: string;
  createdAt: Date;
}

/**
 * WebRTC signaling + the server's record of the video session.
 *  - A room only exists for a real notarization request (its room code is stored with the request).
 *  - Joining as `notary` requires a valid notary token; the notary identity comes from the token, not from the message.
 *  - Recording chunks are sent over this authenticated socket; role and room come from the server's own state.
 */
@WebSocketGateway({
  cors: { origin: allowedOrigins(), methods: ['GET', 'POST'] },
  namespace: '/signaling',
  maxHttpBufferSize: 25 * 1024 * 1024, // recording chunks travel over the socket
})
export class SignalingGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(SignalingGateway.name);
  private rooms = new Map<string, Room>();
  private socketToRoom = new Map<string, string>();

  constructor(
    @InjectRepository(NotarizationRequestEntity) private requestRepo: Repository<NotarizationRequestEntity>,
    @InjectRepository(CasePartyEntity) private partyRepo: Repository<CasePartyEntity>,
    private auth: AuthService,
    private sessions: SessionService,
  ) {}

  handleConnection(client: Socket) {
    this.logger.log(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
    const roomId = this.socketToRoom.get(client.id);
    if (roomId) {
      void this.leaveRoom(client, roomId);
    }
  }

  private reject(client: Socket, reason: string) {
    client.emit('join-error', { reason });
    this.logger.warn(`Join rejected for ${client.id}: ${reason}`);
  }

  @SubscribeMessage('join-room')
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; role: Role; token?: string },
  ) {
    const { roomId, role, token } = data || ({} as any);
    if (typeof roomId !== 'string' || !roomId || (role !== 'citizen' && role !== 'notary')) {
      return this.reject(client, 'Invalid join request');
    }
    if (this.socketToRoom.has(client.id)) return this.reject(client, 'Already in a room');

    // The room must belong to a real notarization request, or to one seat (party) of a multi-party case
    const legacy = await this.requestRepo.findOne({ where: { videoRoomId: roomId } });
    const seat = legacy ? null : await this.partyRepo.findOne({ where: { videoRoomId: roomId } });
    if (!legacy && !seat) return this.reject(client, 'No notarization request is linked to this room');
    if (legacy && legacy.state === 'REVOKED') return this.reject(client, 'This room was cancelled');
    const request = legacy
      ? { id: legacy.id, citizenDid: legacy.citizenDid, citizenAddress: legacy.citizenAddress }
      : { id: seat!.caseId, citizenDid: seat!.did, citizenAddress: seat!.address };

    // Identity comes only from a verified token, never from what the client says about itself
    let notaryId: string | undefined;
    let verifiedDid: string;
    let verifiedAddress: string;
    if (role === 'notary') {
      const notary = token ? this.auth.verifyNotaryToken(token) : null;
      if (!notary) return this.reject(client, 'Notary sign-in required');
      notaryId = notary.id;
      verifiedDid = notary.did;
      verifiedAddress = notary.address;
    } else {
      const citizen = token ? this.auth.verifyCitizenToken(token) : null;
      if (!citizen) return this.reject(client, 'Citizen sign-in required');
      if (citizen.requestId !== request.id || citizen.roomId !== roomId || citizen.address.toLowerCase() !== request.citizenAddress.toLowerCase()) {
        return this.reject(client, 'This room belongs to a different citizen');
      }
      verifiedDid = request.citizenDid;
      verifiedAddress = request.citizenAddress;
    }

    // One participant per role: a second connection with the same role is refused
    const existing = this.rooms.get(roomId);
    if (existing && Array.from(existing.participants.values()).some((p) => p.role === role)) {
      return this.reject(client, `A ${role} is already in this room`);
    }

    if (!existing) {
      this.rooms.set(roomId, { id: roomId, participants: new Map(), requestId: request.id, createdAt: new Date() });
    }
    const room = this.rooms.get(roomId)!;
    room.participants.set(client.id, { socketId: client.id, role, address: verifiedAddress, did: verifiedDid, notaryId, joinedAt: new Date() });
    this.socketToRoom.set(client.id, roomId);

    await this.sessions.recordJoin(roomId, role, { notaryId, notaryDid: role === 'notary' ? verifiedDid : undefined, address: verifiedAddress });

    client.join(roomId);
    client.to(roomId).emit('peer-joined', { socketId: client.id, role, participantCount: room.participants.size });
    client.emit('room-state', {
      roomId,
      participantCount: room.participants.size,
      participants: Array.from(room.participants.values()).map((p) => ({ socketId: p.socketId, role: p.role, joinedAt: p.joinedAt })),
    });
    this.logger.log(`${role} joined room ${roomId}. Participants: ${room.participants.size}`);
  }

  /** Only a participant of the same room may exchange signaling messages with another participant of it. */
  private peer(client: Socket, targetSocketId: string): boolean {
    const roomId = this.socketToRoom.get(client.id);
    return !!roomId && this.socketToRoom.get(targetSocketId) === roomId;
  }

  @SubscribeMessage('offer')
  handleOffer(@ConnectedSocket() client: Socket, @MessageBody() data: { targetSocketId: string; offer: RTCSessionDescriptionInit }) {
    if (!this.peer(client, data?.targetSocketId)) return;
    this.server.to(data.targetSocketId).emit('offer', { fromSocketId: client.id, offer: data.offer });
  }

  @SubscribeMessage('answer')
  handleAnswer(@ConnectedSocket() client: Socket, @MessageBody() data: { targetSocketId: string; answer: RTCSessionDescriptionInit }) {
    if (!this.peer(client, data?.targetSocketId)) return;
    this.server.to(data.targetSocketId).emit('answer', { fromSocketId: client.id, answer: data.answer });
  }

  @SubscribeMessage('ice-candidate')
  handleIceCandidate(@ConnectedSocket() client: Socket, @MessageBody() data: { targetSocketId: string; candidate: RTCIceCandidateInit }) {
    if (!this.peer(client, data?.targetSocketId)) return;
    this.server.to(data.targetSocketId).emit('ice-candidate', { fromSocketId: client.id, candidate: data.candidate });
  }

  @SubscribeMessage('leave-room')
  async handleLeaveRoom(@ConnectedSocket() client: Socket) {
    const roomId = this.socketToRoom.get(client.id);
    if (roomId) await this.leaveRoom(client, roomId);
  }

  /** Recording chunk from a participant's device. The server hashes, stores and chains it. */
  @SubscribeMessage('stream-chunk')
  async handleStreamChunk(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { chunkIndex: number; chunk: Buffer | ArrayBuffer },
  ) {
    const roomId = this.socketToRoom.get(client.id);
    const participant = roomId ? this.rooms.get(roomId)?.participants.get(client.id) : undefined;
    if (!roomId || !participant) return { ok: false, error: 'Not in a room' };
    try {
      const bytes = data?.chunk instanceof ArrayBuffer ? new Uint8Array(data.chunk) : new Uint8Array(data?.chunk as Buffer);
      const ledger = await this.sessions.addChunk(roomId, participant.role, data?.chunkIndex, bytes);
      return { ok: true, count: ledger.count };
    } catch (e: any) {
      return { ok: false, error: e?.message || 'Chunk rejected' };
    }
  }

  private async leaveRoom(client: Socket, roomId: string) {
    const room = this.rooms.get(roomId);
    const who = room?.participants.get(client.id);
    if (room) {
      room.participants.delete(client.id);
      client.to(roomId).emit('peer-left', { socketId: client.id });
      client.leave(roomId);
      if (room.participants.size === 0) this.rooms.delete(roomId);
    }
    this.socketToRoom.delete(client.id);
    if (who) await this.sessions.recordLeave(roomId, who.role);
  }

  getActiveRooms(): Array<{ id: string; participantCount: number; createdAt: Date }> {
    return Array.from(this.rooms.values()).map((r) => ({ id: r.id, participantCount: r.participants.size, createdAt: r.createdAt }));
  }
}
