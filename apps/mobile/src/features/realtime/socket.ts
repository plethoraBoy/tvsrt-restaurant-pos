import { io, type Socket } from "socket.io-client";
import { getApiBaseUrl } from "@/lib/api";
import { getCachedSession } from "@/lib/storage/secure";
import { useSessionStore } from "@/store/session";

let socket: Socket | null = null;
let activeBranchId: string | undefined;

/** Socket.IO is served by the API origin; the HTTP client URL includes /api. */
function socketOrigin(): string {
  return getApiBaseUrl().replace(/\/api\/?$/, "") || "/";
}

function socketAuth() {
  return {
    token: getCachedSession()?.accessToken,
    pairingToken: useSessionStore.getState().pairingToken,
  };
}

function joinRooms(instance: Socket): void {
  const room = activeBranchId ?? "all";
  instance.emit("join:branch", room);
  instance.emit("join:kitchen", room);
}

/** Connect once with the current session credentials; safe to call repeatedly. */
export function connectMobileSocket(branchId?: string | null): Socket {
  if (branchId) activeBranchId = branchId;
  if (!socket) {
    socket = io(socketOrigin(), {
      autoConnect: false,
      transports: ["websocket", "polling"],
      auth: socketAuth(),
    });
    socket.on("connect", () => {
      if (socket) joinRooms(socket);
    });
  }
  socket.auth = socketAuth();
  if (!socket.connected) socket.connect();
  else joinRooms(socket);
  return socket;
}

export function disconnectMobileSocket(): void {
  if (!socket) return;
  socket.removeAllListeners();
  socket.disconnect();
  socket = null;
  activeBranchId = undefined;
}

export function getMobileSocket(): Socket | null {
  return socket;
}
