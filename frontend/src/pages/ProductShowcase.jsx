import { useRef } from "react";
import PropTypes from "prop-types";

import Header from "../components/Header";
import NavigationSidebar from "../components/NavigationSidebar";

// The DRUMS 3D Explorer is a self-contained build (three.js + React) copied
// from DRUMS-3D-Explorer/drums-kit/dist into public/drums-3d. It is embedded
// in an iframe so its libraries and styles stay separate from this app.
const EXPLORER_SRC = "/drums-3d/index.html";

const ProductShowcase = ({ user, onLogout }) => {
  const frameRef = useRef(null);

  const openFullscreen = () => {
    frameRef.current?.requestFullscreen?.();
  };

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-[#07111f]">
      <Header user={user} onLogout={onLogout} />
      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <NavigationSidebar className="w-full min-w-0 lg:w-56 lg:min-w-56" user={user} />
        <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 p-3 lg:p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-xl font-semibold text-slate-100">DRUMS Interactive 3D Guide</h1>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openFullscreen}
                className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-slate-200 transition hover:border-sky-400 hover:text-white"
              >
                Full screen
              </button>
              <a
                href={EXPLORER_SRC}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-slate-200 transition hover:border-sky-400 hover:text-white"
              >
                Open in new tab
              </a>
            </div>
          </div>
          <iframe
            ref={frameRef}
            title="DRUMS Interactive 3D Guide"
            src={EXPLORER_SRC}
            allow="fullscreen"
            className="min-h-[560px] w-full flex-1 rounded-lg border border-slate-700 bg-black"
          />
        </section>
      </main>
    </div>
  );
};

ProductShowcase.propTypes = {
  user: PropTypes.object,
  onLogout: PropTypes.func,
};

export default ProductShowcase;
