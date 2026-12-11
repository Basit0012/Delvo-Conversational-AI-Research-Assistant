import { SocketProvider } from '../context/SocketContext';
import Chat from './Chat';

// The socket connection only exists while the chat is open, and socket.io-client
// is bundled into this chunk instead of the entry bundle.
export default function ChatRoute() {
  return (
    <SocketProvider>
      <Chat />
    </SocketProvider>
  );
}
