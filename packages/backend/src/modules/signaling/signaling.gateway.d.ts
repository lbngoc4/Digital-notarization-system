import { OnGatewayConnection, OnGatewayDisconnect } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
export declare class SignalingGateway implements OnGatewayConnection, OnGatewayDisconnect {
    server: Server;
    private readonly logger;
    private rooms;
    private socketToRoom;
    handleConnection(client: Socket): void;
    handleDisconnect(client: Socket): void;
    handleJoinRoom(client: Socket, data: {
        roomId: string;
        role: 'citizen' | 'notary';
        address?: string;
        did?: string;
        requestId?: string;
    }): void;
    handleOffer(client: Socket, data: {
        targetSocketId: string;
        offer: RTCSessionDescriptionInit;
    }): void;
    handleAnswer(client: Socket, data: {
        targetSocketId: string;
        answer: RTCSessionDescriptionInit;
    }): void;
    handleIceCandidate(client: Socket, data: {
        targetSocketId: string;
        candidate: RTCIceCandidateInit;
    }): void;
    handleLeaveRoom(client: Socket, data: {
        roomId: string;
    }): void;
    handleNotarySigned(client: Socket, data: {
        roomId: string;
        requestId: string;
        txHash: string;
        tokenId: string;
    }): void;
    handleStreamChunkHash(client: Socket, data: {
        roomId: string;
        chunkHash: string;
        chunkIndex: number;
    }): void;
    private leaveRoom;
    getActiveRooms(): Array<{
        id: string;
        participantCount: number;
        createdAt: Date;
    }>;
}
//# sourceMappingURL=signaling.gateway.d.ts.map