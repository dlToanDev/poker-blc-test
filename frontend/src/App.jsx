import { useEffect, useState } from "react";
import { useWallet } from "./hooks/useWallet.js";
import WalletHeader from "./components/WalletHeader.jsx";
import Lobby from "./pages/Lobby.jsx";
import Room from "./pages/Room.jsx";
import History from "./pages/History.jsx";
import { CONTRACT_ADDRESS, EXPECTED_CHAIN_ID } from "./lib/pokerContract.js";
import { shortenAddress } from "./lib/cardUtils.js";

function parseInitialRoute() {
  const hash = window.location.hash || "";
  const roomMatch = hash.match(/^#\/room\/(\d+)$/);
  if (roomMatch) {
    return { tab: "room", roomId: Number(roomMatch[1]) };
  }
  if (hash === "#/history") {
    return { tab: "history", roomId: null };
  }
  return { tab: "lobby", roomId: null };
}

export default function App() {
  const wallet = useWallet();
  const [route, setRoute] = useState(parseInitialRoute);

  const navigate = (tab, roomId = null) => {
    setRoute({ tab, roomId });
    if (tab === "room" && roomId) {
      window.location.hash = `#/room/${roomId}`;
    } else if (tab === "history") {
      window.location.hash = "#/history";
    } else {
      window.location.hash = "#/";
    }
  };

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseInitialRoute());
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  return (
    <div className="app-shell">
      <WalletHeader
        wallet={wallet}
        activeTab={route.tab}
        activeRoomId={wallet.player.activeRoomId}
        onNavigate={(tab) => navigate(tab)}
        onOpenRoom={(rid) => navigate("room", rid)}
      />

      <main className="app-main">
        {route.tab === "lobby" && (
          <Lobby wallet={wallet} onOpenRoom={(rid) => navigate("room", rid)} />
        )}
        {route.tab === "room" && route.roomId && (
          <Room
            roomId={route.roomId}
            wallet={wallet}
            onBackToLobby={() => navigate("lobby")}
            onOpenRoom={(rid) => navigate("room", rid)}
          />
        )}
        {route.tab === "history" && (
          <History wallet={wallet} onOpenRoom={(rid) => navigate("room", rid)} />
        )}
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <span>
            <strong>DLT07</strong>
          </span>
          <span className="footer-meta">
            Chain ID {EXPECTED_CHAIN_ID} • Contract <code>{shortenAddress(CONTRACT_ADDRESS)}</code>
          </span>
        </div>
      </footer>
    </div>
  );
}
