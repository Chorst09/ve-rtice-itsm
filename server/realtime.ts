import type http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';

export interface PresenceViewer {
  clientId: string;
  userId: string;
  userName: string;
  userRole: string;
  ticketId: string;
  joinedAt: string;
}

interface ConnectedMeta {
  clientId: string;
  userId: string;
  userName: string;
  userRole: string;
  ticketId: string | null;
}

export class RealtimeHub {
  private wss: WebSocketServer;
  private clients = new Map<WebSocket, ConnectedMeta>();

  constructor(server: http.Server) {
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws) => {
      const clientId = `ws-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      this.clients.set(ws, {
        clientId,
        userId: 'anonymous',
        userName: 'Operador',
        userRole: 'agent',
        ticketId: null,
      });

      this.sendJson(ws, {
        type: 'connected',
        clientId,
        presenceByTicket: this.getPresenceSnapshot(),
      });

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as {
            type?: string;
            userId?: string;
            userName?: string;
            userRole?: string;
            ticketId?: string | null;
          };

          const meta = this.clients.get(ws);
          if (!meta) return;

          if (msg.type === 'identify') {
            meta.userId = String(msg.userId || meta.userId).slice(0, 80);
            meta.userName = String(msg.userName || meta.userName).slice(0, 80);
            meta.userRole = String(msg.userRole || meta.userRole).slice(0, 40);
            this.broadcastPresence();
          } else if (msg.type === 'presence:join') {
            meta.userId = String(msg.userId || meta.userId).slice(0, 80);
            meta.userName = String(msg.userName || meta.userName).slice(0, 80);
            meta.userRole = String(msg.userRole || meta.userRole).slice(0, 40);
            meta.ticketId = msg.ticketId ? String(msg.ticketId).slice(0, 80) : null;
            this.broadcastPresence();
          } else if (msg.type === 'presence:leave') {
            meta.ticketId = null;
            this.broadcastPresence();
          }
        } catch {
          // Ignore malformed WS payloads
        }
      });

      ws.on('close', () => {
        this.clients.delete(ws);
        this.broadcastPresence();
      });
    });
  }

  private sendJson(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  public getPresenceSnapshot(): Record<string, PresenceViewer[]> {
    const map: Record<string, PresenceViewer[]> = {};
    const nowIso = new Date().toISOString();
    for (const meta of this.clients.values()) {
      if (!meta.ticketId) continue;
      if (!map[meta.ticketId]) map[meta.ticketId] = [];
      if (!map[meta.ticketId].some((v) => v.userId === meta.userId)) {
        map[meta.ticketId].push({
          clientId: meta.clientId,
          userId: meta.userId,
          userName: meta.userName,
          userRole: meta.userRole,
          ticketId: meta.ticketId,
          joinedAt: nowIso,
        });
      }
    }
    return map;
  }

  public getConnectedClientsCount(): number {
    return this.clients.size;
  }

  public broadcastPresence(): void {
    this.broadcast({
      type: 'presence:update',
      presenceByTicket: this.getPresenceSnapshot(),
      connectedCount: this.clients.size,
    });
  }

  public broadcast(payload: Record<string, unknown>): void {
    const serialized = JSON.stringify(payload);
    for (const ws of this.clients.keys()) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(serialized);
      }
    }
  }
}
