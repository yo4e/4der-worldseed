const paths={
facet:'m12 2 9 6v9l-9 5-9-5V8Zm0 0L8 13l4 9m-9-14 5 5 13-5-9 14',
landscape:'M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Zm0 10 5-4 4 3 4-6 5 6M7 8a1.4 1.4 0 1 0 2.8 0A1.4 1.4 0 1 0 7 8',
door:'M2 21h20M6 21V4h12v17M6 4l8-2v20l-8-1M11 12v.5',
pencil:'M4 16 16 4l4 4L8 20l-5 1Zm10-10 4 4m-7 10h10',
undo:'M8 4 3 9l5 5M4 9h10a6 6 0 0 1 0 12h-3',
redo:'M16 4l5 5-5 5m4-5H10a6 6 0 0 0 0 12h3',
down:'m6 9 6 6 6-6',close:'M6 6l12 12M6 18 18 6',
save:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.2Q12 12.5 12 14m0 3v.1',
mountain:'M2 18 9 5l7 13Zm11-7 3-5 6 12h-6M6 11l3 1 2-2',
houses:'M3 21V10l6-6 6 6v11H3Zm12-9 3-3 4 4v8h-7M7 21v-6h4v6M9 9v1',
bookmark:'M6 3h12v18l-6-4-6 4ZM9 8h6',
code:'m7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
dice:'m8 2 12 4q3 1 2 4l-4 10q-1 3-4 2L4 18q-3-1-2-4L6 4q.5-2 2-2M8 15v.1M12 12v.1M16 9v.1',
plus:'M12 5v14M5 12h14',minus:'M5 12h14',
walk:'M14 4a1.55 1.55 0 1 0 0 .1M5 14l2-5 5-1 3 4 4 1m-7-5-2 7 5 1 1 6m-6-7-2 4-4 2',
orbit:'m2 8 10-5 10 5-10 5Zm0 5 10 5 10-5M2 17l10 5 10-5',
route:'M7 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Zm0 0h10a3 3 0 1 1 0 6H7a3 3 0 1 0 0 6h10m5 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
home:'m3 11 9-8 9 8M5 10v11h14V10M10 21v-7h4v7',
spark:'m10 3 2.4 6.7L19 12l-6.6 2.3L10 21l-2.3-6.7L1 12l6.7-2.3ZM19 2v6m-3-3h6',
send:'M12 20V4M5 11l7-7 7 7',arrow:'M4 12h16m-6-6 6 6-6 6',
play:'m7 4 13 8-13 8Z',pause:'M9 5v14M15 5v14',
sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
spring:'M12 9C2 1 22 1 12 9ZM15 11C20-1 26 17 15 11ZM14 15C27 16 11 27 14 15ZM10 15C13 27-3 16 10 15ZM9 11C-2 17 4-1 9 11ZM12 12v1',
leaf:'M5 19C-3 4 16 7 20 3c0 14-6 21-15 16ZM3 22l11-11',
snow:'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3m-6 16 3-3 3 3M3 10l4-1-1-4m12 14-1-4 4-1M3 14l4 1-1 4M18 5l-1 4 4 1',
pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
tree:'m12 2-6 8h3l-5 8h16l-5-8h3Zm0 16v4',
copy:'M9 9h12v12H9zM5 15H3V3h12v2',
share:'M8 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM21 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm0 14a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM8 11l7-5m-7 7 7 5',
locate:'M12 2v4m0 12v4M2 12h4m12 0h4m-2 0a8 8 0 1 1-16 0 8 8 0 1 1 16 0Zm-7 0a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z',
check:'m4 12 5 5L20 6',external:'M10 5H4v15h15v-6m-9 0L20 4m-7 0h7v7',
camera:'M3 8h4l2-3h6l2 3h4v12H3Zm13 5a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
tools:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z'
};
export function icon(key){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':key==='dice'?2.4:1.8,'stroke-linejoin':'round','stroke-linecap':'round','aria-hidden':true}))svg.setAttribute(k,v);
  const p=document.createElementNS(svg.namespaceURI,'path');
  p.setAttribute('d',paths[key]);svg.append(p);
  return svg;
}
export function icons(){for(const item of document.querySelectorAll('[data-i]'))item.prepend(icon(item.dataset.i))}
