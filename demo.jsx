import React, { useState, useEffect } from 'react';
import { MousePointer2, Sparkles, Wand2, RefreshCcw } from 'lucide-react';

export default function WiggleAd() {
    const [sceneState, setSceneState] = useState({
        text1: false,
        text2: false,
        text3: false,
        articleVisible: false,
        cursorActive: false,
        cursorPos: { x: 50, y: 120 }, // Off-screen bottom
        zoom: false,
        wiggle: false,
        flash: false,
        isAI: false,
        highlighted: false,
        menuVisible: false,
        answering: false,
        finalLogo: false,
    });

    const startAd = () => {
        // Reset state for snappy replay
        setSceneState({
            text1: false, text2: false, text3: false,
            articleVisible: false, cursorActive: false, cursorPos: { x: 50, y: 120 },
            zoom: false, wiggle: false, flash: false, isAI: false,
            highlighted: false, menuVisible: false, answering: false, finalLogo: false,
        });

        // Highly compressed, snappy timeline for better pacing
        const timeline = [
            { time: 200, updates: { text1: true } },
            { time: 1600, updates: { text1: false, articleVisible: true, cursorActive: true, cursorPos: { x: 75, y: 85 } } },
            { time: 2100, updates: { cursorPos: { x: 42, y: 52 } } }, // Snap cursor to article
            { time: 2600, updates: { zoom: true } }, // Instant punch-in
            { time: 3000, updates: { wiggle: true } }, // Fast wiggle
            { time: 3300, updates: { wiggle: false, flash: true, isAI: true, text2: true } }, // AI Activation!
            { time: 3600, updates: { flash: false } },
            { time: 3900, updates: { cursorPos: { x: 58, y: 52 }, highlighted: true } }, // Swift highlight drag
            { time: 4300, updates: { menuVisible: true, cursorPos: { x: 60, y: 62 } } }, // Menu spring-pops
            { time: 4800, updates: { cursorPos: { x: 60, y: 62 }, answering: true } }, // Click action
            { time: 7500, updates: { text2: false, zoom: false, articleVisible: false, menuVisible: false, answering: false, cursorActive: false } }, // Snap out
            { time: 8000, updates: { finalLogo: true } },
        ];

        const timeouts = timeline.map(event => {
            return setTimeout(() => {
                setSceneState(prev => ({ ...prev, ...event.updates }));
            }, event.time);
        });

        return () => timeouts.forEach(clearTimeout);
    };

    useEffect(() => {
        startAd();
    }, []);

    return (
        <div className="relative w-full h-screen bg-[#050505] text-white overflow-hidden font-sans selection:bg-purple-500/30">

            {/* SVG Definitions for our custom aesthetic gradient cursor */}
            <svg width="0" height="0" className="absolute">
                <defs>
                    <linearGradient id="ai-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#c084fc" /> {/* Purple 400 */}
                        <stop offset="100%" stopColor="#60a5fa" /> {/* Blue 400 */}
                    </linearGradient>
                </defs>
            </svg>

            <style>{`
        /* Snappy Apple-like easing */
        .ease-snappy { transition-timing-function: cubic-bezier(0.16, 1, 0.3, 1); }
        /* Spring bounce for menus popping up */
        .ease-spring { transition-timing-function: cubic-bezier(0.34, 1.56, 0.64, 1); }
        
        @keyframes fast-wiggle {
          0%, 100% { transform: rotate(0deg); }
          25% { transform: rotate(-25deg); }
          50% { transform: rotate(25deg); }
          75% { transform: rotate(-15deg); }
        }
        .animate-fast-wiggle { animation: fast-wiggle 0.3s ease-in-out infinite; }
        
        @keyframes micro-pulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.05); }
        }
        .animate-micro-pulse { animation: micro-pulse 2s ease-in-out infinite; }

        @keyframes aura-spin {
          from { transform: rotate(0deg) scale(1.2); }
          to { transform: rotate(360deg) scale(1.2); }
        }
        .animate-aura { animation: aura-spin 3s linear infinite; }
        
        @keyframes flash-ring {
          0% { box-shadow: 0 0 0 0 rgba(192, 132, 252, 0.8); opacity: 1; }
          100% { box-shadow: 0 0 0 80px rgba(192, 132, 252, 0); opacity: 0; }
        }
        .animate-flash-ring { animation: flash-ring 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
      `}</style>

            {/* --- Ambient Background --- */}
            <div className={`absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(96,165,250,0.05)_0%,transparent_60%)] transition-opacity duration-1000 ${sceneState.isAI ? 'opacity-100' : 'opacity-0'}`} />

            { }
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-50">
                <h1 className={`text-4xl md:text-5xl font-medium tracking-tight transition-all duration-700 ease-snappy absolute ${sceneState.text1 ? 'opacity-100 translate-y-0 blur-none' : 'opacity-0 translate-y-4 blur-sm'}`}>
                    Read at the speed of thought.
                </h1>

                <div className={`absolute bottom-16 transition-all duration-700 ease-snappy flex flex-col items-center gap-2 ${sceneState.text2 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
                    <div className="px-3 py-1 rounded-full bg-white/10 border border-white/10 backdrop-blur-md flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-purple-400 animate-pulse"></div>
                        <span className="text-xs font-medium uppercase tracking-widest text-gray-300">AI Mode Active</span>
                    </div>
                </div>
            </div>

            { }
            <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
                <div
                    className={`relative w-[700px] h-[450px] rounded-xl border border-white/[0.08] bg-[#050505] shadow-2xl p-10 transition-all duration-[800ms] ease-snappy origin-center
            ${sceneState.articleVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-24'}
            ${sceneState.zoom ? 'scale-[2.2] shadow-[0_0_80px_rgba(192,132,252,0.1)]' : 'scale-100'}
          `}
                >
                    {/* Super minimal header */}
                    <div className="flex gap-1.5 mb-8">
                        <div className="w-2 h-2 rounded-full bg-white/20" />
                        <div className="w-2 h-2 rounded-full bg-white/20" />
                    </div>

                    <div className="max-w-xl space-y-5">
                        <div className="h-6 w-2/3 bg-white/10 rounded" />
                        <div className="space-y-2">
                            <div className="h-3 w-full bg-white/5 rounded" />
                            <div className="h-3 w-4/5 bg-white/5 rounded" />
                        </div>

                        <p className="text-sm text-gray-400 font-serif leading-relaxed mt-6 relative">
                            The fundamental nature of quantum mechanics implies that
                            <span className="relative inline-block mx-1">
                                {/* Fluid Highlight Micro-animation */}
                                <span className={`absolute inset-0 bg-blue-500/25 origin-left transition-transform duration-[400ms] ease-snappy rounded-sm -m-0.5 ${sceneState.highlighted ? 'scale-x-100' : 'scale-x-0'}`}></span>
                                <span className={`relative transition-colors duration-300 ${sceneState.highlighted ? 'text-white' : 'text-gray-400'}`}>information transfers instantly</span>
                            </span>
                            across vast distances.
                        </p>

                        <div className="space-y-2 mt-6">
                            <div className="h-3 w-full bg-white/5 rounded" />
                            <div className="h-3 w-1/2 bg-white/5 rounded" />
                        </div>
                    </div>

                    { }
                    <div
                        className={`absolute z-20 left-[62%] top-[45%] transform -translate-x-1/2 -translate-y-1/2 w-56 bg-black/80 border border-white/10 rounded-lg shadow-2xl p-1.5 transition-all duration-500 ease-spring backdrop-blur-xl
              ${sceneState.menuVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-90 pointer-events-none'}
            `}
                    >
                        {!sceneState.answering ? (
                            <div className="space-y-0.5">
                                {/* Menu items stagger slightly */}
                                <div className={`px-2 py-1.5 bg-white/10 rounded text-white text-[10px] flex items-center space-x-2 transition-all duration-300 ${sceneState.menuVisible ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2'}`}>
                                    <Sparkles className="w-3 h-3 text-purple-400" />
                                    <span>Explain concept</span>
                                </div>
                                <div className={`px-2 py-1.5 text-gray-400 text-[10px] flex items-center space-x-2 transition-all duration-300 delay-75 ${sceneState.menuVisible ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2'}`}>
                                    <Wand2 className="w-3 h-3" />
                                    <span>Summarize</span>
                                </div>
                            </div>
                        ) : (
                            <div className="p-2 text-[10px] text-gray-300">
                                <p className="leading-relaxed">
                                    <span className="font-medium text-white">Like magic dice:</span> If you roll a 6 on one, the other shows a 6 instantly, even across the universe. <span className="inline-block w-1 h-2.5 bg-white ml-0.5 animate-pulse align-middle"></span>
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            { }
            <div
                className={`absolute z-[100] pointer-events-none transition-all ease-snappy flex items-center justify-center
          ${sceneState.cursorActive ? 'opacity-100' : 'opacity-0'}
          ${sceneState.wiggle ? 'animate-fast-wiggle' : ''}
          ${sceneState.zoom ? 'duration-[200ms]' : 'duration-[600ms]'}
        `}
                style={{
                    left: `${sceneState.cursorPos.x}%`,
                    top: `${sceneState.cursorPos.y}%`,
                    transform: 'translate(-30%, -20%)' // Adjust anchor point to cursor tip
                }}
            >
                {/* Flash effect on activation */}
                {sceneState.flash && (
                    <div className="absolute rounded-full animate-flash-ring"></div>
                )}

                <div className={`relative transition-all duration-500 ease-spring ${sceneState.isAI ? 'scale-110 animate-micro-pulse' : 'scale-100'}`}>
                    {!sceneState.isAI ? (
                        // Standard Minimal Cursor
                        <MousePointer2 className="w-7 h-7 text-white drop-shadow-[0_4px_8px_rgba(0,0,0,0.5)] fill-black" strokeWidth={1.5} />
                    ) : (
                        // AI Empowered Cursor
                        <div className="relative flex items-center justify-center">
                            {/* Rotating Gradient Aura */}
                            <div className="absolute w-12 h-12 bg-[conic-gradient(from_0deg,transparent,rgba(192,132,252,0.4),rgba(96,165,250,0.4),transparent)] rounded-full animate-aura blur-[6px]"></div>

                            {/* Core Cursor - White fill with gradient stroke */}
                            <MousePointer2
                                className="w-7 h-7 relative z-10 drop-shadow-[0_0_12px_rgba(192,132,252,0.6)]"
                                fill="#ffffff"
                                stroke="url(#ai-gradient)"
                                strokeWidth={2}
                            />
                        </div>
                    )}
                </div>
            </div>

            { }
            <div className={`absolute inset-0 flex flex-col items-center justify-center z-50 transition-all duration-700 ease-snappy bg-black/60 backdrop-blur-sm ${sceneState.finalLogo ? 'opacity-100 scale-100' : 'opacity-0 scale-110 pointer-events-none'}`}>
                <div className="flex items-center space-x-3 mb-6">
                    <MousePointer2 className="w-8 h-8 text-transparent fill-white relative z-10" stroke="url(#ai-gradient)" strokeWidth={2.5} />
                    <h1 className="text-6xl md:text-8xl font-semibold tracking-tighter bg-gradient-to-br from-white to-gray-500 bg-clip-text text-transparent">
                        Wiggle
                    </h1>
                </div>

                <button
                    onClick={startAd}
                    className="mt-8 flex items-center space-x-2 px-5 py-2.5 rounded-full bg-white text-black hover:scale-105 transition-all duration-300 ease-spring text-xs font-semibold uppercase tracking-wider"
                >
                    <RefreshCcw className="w-3.5 h-3.5" />
                    <span>Replay Ad</span>
                </button>
            </div>

        </div>
    );
}