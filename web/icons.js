'use strict'
const glyphs={
 display:'M3 3.5h18a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1m9 13v4m-5 0h10M7 8h3m-3 3h7',
 mic:'M8 6a4 4 0 0 1 8 0v4a4 4 0 0 1-8 0V6Zm-3 4a7 7 0 0 0 14 0m-7 7v5m-4 0h8',
 back:'M19 12H5m6-7-7 7 7 7',forward:'M5 12h14m-6-7 7 7-7 7',next:'m9 6 6 6-6 6',down:'m6 9 6 6 6-6',plus:'M5 12h14M12 5v14',close:'m6 6 12 12M18 6 6 18',tick:'m5 12 4 4L19 6',expand:'M14 4h6v6m0-6-7 7M10 20H4v-6m0 6 7-7',collapse:'M14 4v6h6M20 4l-6 6m-4 10v-6H4m0 6 6-6',
 tune:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M7 4v4h4V4zM13 10v4h4v-4zM7 16v4h4v-4z',
 layers:'m3 8 9-5 9 5-9 5-9-5Zm0 4 9 5 9-5M3 16l9 5 9-5',speech:'M5 17H4a2 2 0 0 1-2-2V5q0-2 2-2h12q2 0 2 2v9q0 2-2 2H9l-4 4zM21 8v10q0 1-2 1h-2v3l-5-3',
 list:'M9 6h12M9 12h12M9 18h12M3 5l1 1 2-2M3 11l1 1 2-2M3 17l1 1 2-2',clip:'m9 12 6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l8-8m4 9-6 6',file:'M14 3H5v18h14V8zm0 0v5h5M8 12h8m-8 4h6',folder:'M3 6q0-2 2-2h4l2 3h8q2 0 2 2v9q0 2-2 2H5q-2 0-2-2zM3 10h18',
 box:'M4 8v13h16V8M3 3h18v5H3zM10 13h4',download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',upload:'M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4',
 play:'M7 4v16l13-8z',pause:'M7 5v14M17 5v14',stop:'M5 5h14v14H5z',refresh:'M4 9a8 8 0 1 1 .4 7M4 3v6h6',clock:'M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 1 1 17 0ZM12 7v5l4 2',
 edit:'M13 6 4 15l-1 6 6-1 9-9zm1-1 3-3 5 5-3 3M4 15l5 5',copy:'M8 8h12v13H8zM4 16H3V3h12v1',
 link:'M10 14l4-4M9 9l4-4a4.5 4.5 0 0 1 6 6l-3 3M8 10l-3 3a4.5 4.5 0 0 0 6 6l4-4',
 report:'M4 19V5h16v14zM7 15v-3m5 3V8m5 7v-5',eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
 arrow:'M12 20V4m-7 7 7-7 7 7',spark:'M11 3q0 9 9 9-9 0-9 9 0-9-9-9 9 0 9-9ZM19 2v6m-3-3h6',info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v5m0-9v.2',flag:'M5 21V4q4-2 8 0t7 0v10q-3 2-7 0t-8 0',
 search:'M16 16l5 5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z',lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
 key:'M11 14l-7 7H2v-4l8-8m11-1a6 6 0 1 1-12 0 6 6 0 1 1 12 0ZM16 7h.1',shield:'M12 2 4 5v7q0 6 8 10 8-4 8-10V5zm-4 9 3 3 5-5',
 inbox:'M3 13 6 4h12l3 9v7H3zM3 13h5l2 3h4l2-3h5',split:'M5 4v12q0 3 3 3h12m-4-4 4 4-4 4M5 10h9q4 0 4-4V3m-3 3 3-3 3 3',
 mark:'M6 3h12v18l-6-4-6 4z',alert:'m12 3 10 17H2L12 3ZM12 9v4m0 3v.2',chat:'M4 4h16v13H9l-5 4zM8 9h8m-8 4h5',terminal:'M3 4h18v16H3zm4 5 3 3-3 3m6 0h4',dots:'M5 12h.5M12 12h.5M19 12h.5',
 grid:'M3 3h18v18H3zM3 9h18M3 15h18M10 3v18',send:'m4 4 17 8-17 8 3-8zm3 8h14',
 help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM9 9a3 3 0 1 1 5 2.2q-2 1.3-2 2.8m0 3v.1'
}
const icon=(id,size=17)=>id?`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${id==='dots'?3.5:1.75}" stroke-linecap="round" stroke-linejoin="round"><path d="${glyphs[id]||glyphs.info}"/></svg>`:''
