function PaperPlane() {
  return (
    <svg aria-hidden="true" viewBox="0 0 400 180" className="w-full max-w-105">
      <g fill="white">
        <path d="M26 92a20 20 0 0 1 19-20 31 31 0 0 1 60 4 17 17 0 0 1 17 16Z"/>
        <path d="M285 128a14 14 0 0 1 15-14 23 23 0 0 1 45-5 19 19 0 0 1 22 19Z"/>
      </g>
      <path d="M22 155C143 185 158 96 116 111S126 199 203 106" fill="none"
        stroke="#6687da" strokeWidth="2.5" strokeDasharray="5 8" strokeLinecap="round"/>
      <path fill="#91b4ff" d="M138 65 296 12 191 86Z"/>
      <path fill="#183fad" d="M191 86 296 12 200 128Z"/>
      <path fill="#618bff" d="M200 128 209 93 296 12Z"/>
      <path fill="#305ef5" d="M209 93 296 12 255 120Z"/>
      <path fill="#f4ae32" d="m134 22 4 12 12 4-12 4-4 12-4-12-12-4 12-4ZM329 53l3 9 9 3-9 3-3 9-3-9-9-3 9-3Z"/>
    </svg>
  );
}

export default function Home() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-6 sm:px-12">
      <header className="flex items-center justify-between py-7">
        <span className="flex items-center gap-2 text-xl font-bold tracking-tight">
          <svg aria-hidden="true" viewBox="0 0 32 32" className="size-8">
            <rect width="32" height="32" rx="9" fill="#305ef5"/>
            <path fill="white" d="M6 14 26 6 20 26 15 18 22 10 13 17Z"/>
          </svg>
          Launchpad
        </span>
        <span className="rounded-full border border-blue-200 bg-white/70 px-3 py-1 text-sm text-blue-800">Early preview</span>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center pb-16 text-center">
        <PaperPlane />
        <h1 className="mt-5 text-[clamp(2.5rem,6vw,5rem)] leading-[1.04] font-bold tracking-[-0.055em]">
          Get your app ready<br/><span className="text-[#305ef5]">to go live.</span>
        </h1>
        <p className="mt-6 max-w-lg text-lg leading-relaxed text-slate-600">
          Built an app on your laptop? Soon you’ll get a simple checklist showing what you need to put it online.
        </p>
        <p className="mt-9 flex items-center gap-2 text-sm font-medium text-slate-600">
          <span className="size-2 rounded-full bg-amber-400" />
          Project uploads are coming soon
        </p>
      </main>
    </div>
  );
}
