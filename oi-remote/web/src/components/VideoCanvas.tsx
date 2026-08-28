import React from 'react';

interface VideoCanvasProps {
  streamUrl: string | null;
  showStream: boolean;
}

const VideoCanvas: React.FC<VideoCanvasProps> = ({ streamUrl, showStream }) => {
  if (!showStream || !streamUrl) {
    return null;
  }

  return (
    <div className="fixed bottom-4 right-4 w-64 h-auto bg-black border border-teal-500/60 shadow-2xl rounded-xl overflow-hidden z-50 group animate-rise">
      <img
        src={streamUrl}
        alt="Desktop Stream"
        className="w-full h-full object-contain aspect-video"
        onError={(e) => {
          console.error('Stream error:', e);
        }}
      />
      <div className="absolute top-0 left-0 right-0 flex justify-between items-center bg-gradient-to-b from-black/70 to-transparent text-white text-[10px] uppercase tracking-wider px-2 py-1.5">
        <span className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
          Live
        </span>
        <span className="opacity-70">Desktop</span>
      </div>
    </div>
  );
};

export default VideoCanvas;
