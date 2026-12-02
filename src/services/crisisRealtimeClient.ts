import type {
  ClaimRecord,
  ClientRecord,
  CrisisOnlineUser,
  CrisisOpeningPreset,
  CrisisOpeningRow,
} from '../types/claims';

export type CrisisConnectionStatus = 'connecting' | 'online_ws' | 'online_sse' | 'reconnecting';

export type CrisisServerEvent =
  | {
      type: 'init';
      clientId: string;
      selfUser: CrisisOnlineUser;
      preset: CrisisOpeningPreset;
      rows: CrisisOpeningRow[];
      linkedClaims?: ClaimRecord[];
      users: CrisisOnlineUser[];
      version: number;
      serverTime: string;
    }
  | {
      type: 'presence:list';
      users: CrisisOnlineUser[];
    }
  | {
      type: 'preset:updated';
      preset: CrisisOpeningPreset;
      actorName: string;
      actorColor: string;
      originClientId: string;
      version: number;
    }
  | {
      type: 'row:updated';
      row: CrisisOpeningRow;
      changedFields: string[];
      appendedRows?: CrisisOpeningRow[];
      actorName: string;
      actorColor: string;
      originClientId: string;
      version: number;
    }
  | {
      type: 'rows:appended';
      rows: CrisisOpeningRow[];
      actorName: string;
      actorColor: string;
      originClientId: string;
      version: number;
    }
  | {
      type: 'row:deleted';
      rowId: string;
      appendedRows?: CrisisOpeningRow[];
      actorName: string;
      actorColor: string;
      originClientId: string;
      version: number;
    }
  | {
      type: 'rows:replaced';
      rows: CrisisOpeningRow[];
      actorName: string;
      actorColor: string;
      originClientId: string;
      version: number;
    }
  | {
      type: 'row:claim_committed';
      row: CrisisOpeningRow;
      claim: ClaimRecord;
      appendedRows?: CrisisOpeningRow[];
      isNew: boolean;
      actorName: string;
      actorColor: string;
      originClientId: string;
      version: number;
    }
  | {
      type: 'claim:upserted';
      claim: ClaimRecord;
      originClientId: string;
    }
  | {
      type: 'client:upserted';
      client: ClientRecord;
      actorName?: string;
      actorColor?: string;
      originClientId: string;
    }
  | {
      type: 'pong';
      ts: number;
    };

const OPERATOR_NAME_KEY = 'sinistroflow_crisis_operator_name_v1';
const SESSION_CLIENT_ID_KEY = 'sinistroflow_crisis_client_id_v1';

export function getOrCreateSessionClientId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_CLIENT_ID_KEY);
    if (existing) return existing;
    const created = `op-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem(SESSION_CLIENT_ID_KEY, created);
    return created;
  } catch {
    return `op-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }
}

export function loadSavedOperatorName(fallbackEmail?: string | null): string {
  try {
    const saved = localStorage.getItem(OPERATOR_NAME_KEY);
    if (saved && saved.trim()) return saved.trim();
  } catch {
    // Ignore storage errors
  }
  if (fallbackEmail) {
    const localPart = fallbackEmail.split('@')[0] || '';
    if (localPart) {
      return localPart.charAt(0).toUpperCase() + localPart.slice(1);
    }
  }
  return 'Operador';
}

export function saveOperatorName(name: string): void {
  try {
    if (name.trim()) {
      localStorage.setItem(OPERATOR_NAME_KEY, name.trim());
    }
  } catch {
    // Ignore storage errors
  }
}

export class CrisisRealtimeClient {
  public readonly clientId: string;
  private operatorName: string;
  private ws: WebSocket | null = null;
  private sse: EventSource | null = null;
  private status: CrisisConnectionStatus = 'connecting';
  private closed = false;
  private reconnectAttempt = 0;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private wsFallbackTimer: number | null = null;
  private preferSse = false;
  private pendingQueue: Array<Record<string, unknown>> = [];

  private readonly onEvent: (event: CrisisServerEvent) => void;
  private readonly onStatusChange: (status: CrisisConnectionStatus) => void;

  constructor(options: {
    clientId: string;
    operatorName: string;
    onEvent: (event: CrisisServerEvent) => void;
    onStatusChange: (status: CrisisConnectionStatus) => void;
  }) {
    this.clientId = options.clientId;
    this.operatorName = options.operatorName;
    this.onEvent = options.onEvent;
    this.onStatusChange = options.onStatusChange;
  }

  private setStatus(next: CrisisConnectionStatus) {
    if (this.status !== next) {
      this.status = next;
      this.onStatusChange(next);
    }
  }

  public connect() {
    this.closed = false;
    if (this.preferSse) {
      this.connectSse();
    } else {
      this.connectWs();
    }
  }

  public disconnect() {
    this.closed = true;
    this.clearTimers();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    if (this.sse) {
      try {
        this.sse.close();
      } catch {
        // Ignore
      }
      this.sse = null;
    }
  }

  public updateOperatorName(name: string) {
    this.operatorName = name.trim() || 'Operador';
    this.sendAction({ type: 'presence:update', name: this.operatorName });
  }

  public sendAction(action: Record<string, unknown>) {
    const payload = {
      ...action,
      clientId: this.clientId,
      actorName: this.operatorName,
    };

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
      return;
    }

    if (this.status === 'online_sse') {
      void this.postActionRest(payload);
      return;
    }

    // Queue offline changes (skip transient cell:focus events when offline)
    if (action.type !== 'cell:focus') {
      this.pendingQueue.push(payload);
      // Also try immediate REST delivery in case WS is mid-handshake
      void this.flushViaRestIfStillOffline();
    }
  }

  private async postActionRest(payload: Record<string, unknown>): Promise<boolean> {
    try {
      const res = await fetch('/api/crisis/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  private async flushViaRestIfStillOffline() {
    if (this.closed || (this.ws && this.ws.readyState === WebSocket.OPEN)) return;
    if (this.pendingQueue.length === 0) return;
    const item = this.pendingQueue[0];
    const ok = await this.postActionRest(item);
    if (ok) {
      this.pendingQueue.shift();
      if (this.pendingQueue.length > 0) {
        void this.flushViaRestIfStillOffline();
      }
    }
  }

  private flushPendingQueue() {
    if (this.pendingQueue.length === 0) return;
    const items = [...this.pendingQueue];
    this.pendingQueue = [];
    for (const item of items) {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify(item));
      } else {
        void this.postActionRest(item);
      }
    }
  }

  private clearTimers() {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.wsFallbackTimer !== null) {
      window.clearTimeout(this.wsFallbackTimer);
      this.wsFallbackTimer = null;
    }
  }

  private scheduleReconnect() {
    if (this.closed) return;
    this.setStatus('reconnecting');
    const delay = Math.min(5000, 1000 * Math.pow(1.6, this.reconnectAttempt));
    this.reconnectAttempt += 1;
    this.reconnectTimer = window.setTimeout(() => {
      if (this.closed) return;
      if (this.preferSse) {
        this.connectSse();
      } else {
        this.connectWs();
      }
    }, delay);
  }

  private connectWs() {
    this.clearTimers();
    this.setStatus(this.reconnectAttempt === 0 ? 'connecting' : 'reconnecting');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const qs = new URLSearchParams({
      clientId: this.clientId,
      name: this.operatorName,
    });
    const wsUrl = `${protocol}//${window.location.host}/ws/crisis?${qs.toString()}`;

    let opened = false;
    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      // If WS doesn't open within 3.5s (e.g. proxy blocks WS upgrade), seamlessly switch to SSE
      this.wsFallbackTimer = window.setTimeout(() => {
        if (!opened && !this.closed) {
          this.preferSse = true;
          try {
            ws.close();
          } catch {
            // Ignore
          }
          this.ws = null;
          this.connectSse();
        }
      }, 3500);

      ws.onopen = () => {
        opened = true;
        this.clearTimers();
        this.reconnectAttempt = 0;
        this.setStatus('online_ws');
        this.flushPendingQueue();
        this.pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 25000);
      };

      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(String(evt.data)) as CrisisServerEvent;
          if (parsed && typeof parsed.type === 'string' && parsed.type !== 'pong') {
            this.onEvent(parsed);
          }
        } catch {
          // Ignore malformed payload
        }
      };

      ws.onerror = () => {
        if (!opened && !this.closed) {
          this.preferSse = true;
        }
      };

      ws.onclose = () => {
        this.clearTimers();
        if (this.ws === ws) {
          this.ws = null;
        }
        if (this.closed) return;
        if (!opened && this.preferSse) {
          this.connectSse();
        } else {
          this.scheduleReconnect();
        }
      };
    } catch {
      this.preferSse = true;
      this.connectSse();
    }
  }

  private connectSse() {
    this.clearTimers();
    this.setStatus(this.reconnectAttempt === 0 ? 'connecting' : 'reconnecting');

    const qs = new URLSearchParams({
      clientId: this.clientId,
      name: this.operatorName,
    });
    const es = new EventSource(`/api/crisis/stream?${qs.toString()}`);
    this.sse = es;

    es.onopen = () => {
      this.reconnectAttempt = 0;
      this.setStatus('online_sse');
      this.flushPendingQueue();
    };

    es.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(String(evt.data)) as CrisisServerEvent;
        if (parsed && typeof parsed.type === 'string') {
          this.onEvent(parsed);
        }
      } catch {
        // Ignore malformed payload
      }
    };

    es.onerror = () => {
      if (this.closed) return;
      try {
        es.close();
      } catch {
        // Ignore
      }
      if (this.sse === es) {
        this.sse = null;
      }
      this.scheduleReconnect();
    };
  }
}
