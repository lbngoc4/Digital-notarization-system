"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var SignalingGateway_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.SignalingGateway = void 0;
const websockets_1 = require("@nestjs/websockets");
const socket_io_1 = require("socket.io");
const common_1 = require("@nestjs/common");
let SignalingGateway = SignalingGateway_1 = class SignalingGateway {
    constructor() {
        this.logger = new common_1.Logger(SignalingGateway_1.name);
        this.rooms = new Map();
        this.socketToRoom = new Map();
    }
    handleConnection(client) {
        this.logger.log(`Client connected: ${client.id}`);
    }
    handleDisconnect(client) {
        this.logger.log(`Client disconnected: ${client.id}`);
        const roomId = this.socketToRoom.get(client.id);
        if (roomId) {
            this.leaveRoom(client, roomId);
        }
    }
    handleJoinRoom(client, data) {
        const { roomId, role, address, did, requestId } = data;
        if (!this.rooms.has(roomId)) {
            this.rooms.set(roomId, {
                id: roomId,
                participants: new Map(),
                requestId,
                createdAt: new Date(),
            });
        }
        const room = this.rooms.get(roomId);
        room.participants.set(client.id, { socketId: client.id, role, address, did, joinedAt: new Date() });
        this.socketToRoom.set(client.id, roomId);
        client.join(roomId);
        client.to(roomId).emit('peer-joined', {
            socketId: client.id,
            role,
            participantCount: room.participants.size,
        });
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
    handleOffer(client, data) {
        this.server.to(data.targetSocketId).emit('offer', {
            fromSocketId: client.id,
            offer: data.offer,
        });
    }
    handleAnswer(client, data) {
        this.server.to(data.targetSocketId).emit('answer', {
            fromSocketId: client.id,
            answer: data.answer,
        });
    }
    handleIceCandidate(client, data) {
        this.server.to(data.targetSocketId).emit('ice-candidate', {
            fromSocketId: client.id,
            candidate: data.candidate,
        });
    }
    handleLeaveRoom(client, data) {
        this.leaveRoom(client, data.roomId);
    }
    handleNotarySigned(client, data) {
        this.server.to(data.roomId).emit('notarization-complete', {
            requestId: data.requestId,
            txHash: data.txHash,
            tokenId: data.tokenId,
            timestamp: new Date().toISOString(),
        });
        this.logger.log(`Notarization complete in room ${data.roomId}: token ${data.tokenId}`);
    }
    handleStreamChunkHash(client, data) {
        const roomId = this.socketToRoom.get(client.id);
        if (roomId) {
            this.server.to(roomId).emit('chunk-hash-received', { chunkIndex: data.chunkIndex });
        }
    }
    leaveRoom(client, roomId) {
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
    getActiveRooms() {
        return Array.from(this.rooms.values()).map(r => ({
            id: r.id,
            participantCount: r.participants.size,
            createdAt: r.createdAt,
        }));
    }
};
exports.SignalingGateway = SignalingGateway;
__decorate([
    (0, websockets_1.WebSocketServer)(),
    __metadata("design:type", socket_io_1.Server)
], SignalingGateway.prototype, "server", void 0);
__decorate([
    (0, websockets_1.SubscribeMessage)('join-room'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket, Object]),
    __metadata("design:returntype", void 0)
], SignalingGateway.prototype, "handleJoinRoom", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('offer'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket, Object]),
    __metadata("design:returntype", void 0)
], SignalingGateway.prototype, "handleOffer", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('answer'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket, Object]),
    __metadata("design:returntype", void 0)
], SignalingGateway.prototype, "handleAnswer", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('ice-candidate'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket, Object]),
    __metadata("design:returntype", void 0)
], SignalingGateway.prototype, "handleIceCandidate", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('leave-room'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket, Object]),
    __metadata("design:returntype", void 0)
], SignalingGateway.prototype, "handleLeaveRoom", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('notary-signed'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket, Object]),
    __metadata("design:returntype", void 0)
], SignalingGateway.prototype, "handleNotarySigned", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('stream-chunk-hash'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket, Object]),
    __metadata("design:returntype", void 0)
], SignalingGateway.prototype, "handleStreamChunkHash", null);
exports.SignalingGateway = SignalingGateway = SignalingGateway_1 = __decorate([
    (0, websockets_1.WebSocketGateway)({
        cors: { origin: '*', methods: ['GET', 'POST'] },
        namespace: '/signaling',
    })
], SignalingGateway);
//# sourceMappingURL=signaling.gateway.js.map