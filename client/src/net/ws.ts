import { Client } from '@stomp/stompjs';
import type { EchoResponse } from '../types/dto';

let stompClient: Client | null = null;

function getClient(): Client {
  if (stompClient && stompClient.connected) {
    return stompClient;
  }
  stompClient = new Client({
    // Prod: VITE_WS_URL = wss://<cloud-run-url>/ws (Vercel can't proxy WS, so
    // connect directly; use wss:// to avoid mixed-content on an HTTPS page).
    // Dev: fall back to the same-origin socket, which the Vite proxy forwards.
    brokerURL: import.meta.env.VITE_WS_URL ?? ('ws://' + window.location.host + '/ws'),
  });
  return stompClient;
}

export function pingEcho(text: string): Promise<EchoResponse> {
  return new Promise((resolve, reject) => {
    const client = getClient();
    const TIMEOUT_MS = 5000;

    let timeoutId: ReturnType<typeof setTimeout>;
    let subscriptionId: string | null = null;

    const cleanup = () => {
      clearTimeout(timeoutId);
      if (subscriptionId && client.connected) {
        client.unsubscribe(subscriptionId);
      }
    };

    const onConnected = () => {
      const sub = client.subscribe('/topic/echo', (message) => {
        cleanup();
        const response = JSON.parse(message.body) as EchoResponse;
        resolve(response);
      });
      subscriptionId = sub.id;

      timeoutId = setTimeout(() => {
        cleanup();
        reject(new Error('Echo timeout after 5s'));
      }, TIMEOUT_MS);

      client.publish({
        destination: '/app/echo',
        body: JSON.stringify({ text }),
      });
    };

    if (client.connected) {
      onConnected();
    } else {
      client.onConnect = onConnected;
      client.onStompError = (frame) => {
        cleanup();
        reject(new Error('STOMP error: ' + frame.headers['message']));
      };
      client.activate();
    }
  });
}
