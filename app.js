'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const refCanvas = $('refCanvas'), pieceCanvas = $('pieceCanvas');
  const rc = refCanvas.getContext('2d'), pc = pieceCanvas.getContext('2d');
  let reference = null, piece = null, selection = null, dragging = null, stream = null, highlights = [];
  const status = text => { $('status').textContent = text; };
  function readImage(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) return reject(new Error('Choose an image file.'));
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Unable to open this image. Try JPEG or PNG.')); };
      img.src = url;
    });
  }
  function setCanvasSize(canvas, img, maxSide = 1100) {
    const factor = Math.min(1, maxSide / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    canvas.width = Math.max(1, Math.round((img.naturalWidth || img.width) * factor));
    canvas.height = Math.max(1, Math.round((img.naturalHeight || img.height) * factor));
  }
  function gridSize() {
    const cols = Number($('cols').value), rows = Number($('rows').value);
    if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 2 || rows < 2 || cols > 100 || rows > 100) throw new Error('Rows and columns must be whole numbers between 2 and 100.');
    return {cols, rows};
  }
  function renderRef() {
    if (!reference) return;
    const {cols, rows} = gridSize();
    rc.clearRect(0, 0, refCanvas.width, refCanvas.height);
    rc.drawImage(reference, 0, 0, refCanvas.width, refCanvas.height);
    rc.strokeStyle = 'rgba(255,255,255,.5)'; rc.lineWidth = 1;
    for (let i=1; i<cols; i++) { const x = i*refCanvas.width/cols; rc.beginPath(); rc.moveTo(x,0); rc.lineTo(x,refCanvas.height); rc.stroke(); }
    for (let i=1; i<rows; i++) { const y = i*refCanvas.height/rows; rc.beginPath(); rc.moveTo(0,y); rc.lineTo(refCanvas.width,y); rc.stroke(); }
    highlights.forEach((m,i) => {
      const x=m.col*refCanvas.width/cols, y=m.row*refCanvas.height/rows;
      rc.fillStyle = i===0 ? 'rgba(88,201,189,.42)' : 'rgba(255,211,111,.24)';
      rc.fillRect(x,y,refCanvas.width/cols,refCanvas.height/rows);
      rc.strokeStyle = i===0 ? '#00ffe1' : '#ffcf64'; rc.lineWidth = Math.max(2,refCanvas.width/350);
      rc.strokeRect(x,y,refCanvas.width/cols,refCanvas.height/rows);
      rc.fillStyle = '#071923'; rc.font = `bold ${Math.max(13,Math.round(refCanvas.width/45))}px sans-serif`;
      rc.fillText(String(i+1),x+4,y+Math.max(15,refCanvas.width/40));
    });
  }
  function renderPiece() {
    if (!piece) return;
    pc.clearRect(0,0,pieceCanvas.width,pieceCanvas.height);
    pc.drawImage(piece,0,0,pieceCanvas.width,pieceCanvas.height);
    if (selection) {
      const {x,y,w,h} = selection;
      pc.fillStyle='rgba(0,0,0,.35)';
      pc.fillRect(0,0,pieceCanvas.width,y); pc.fillRect(0,y,x,h);
      pc.fillRect(x+w,y,pieceCanvas.width-x-w,h);
      pc.fillRect(0,y+h,pieceCanvas.width,pieceCanvas.height-y-h);
      pc.strokeStyle='#65ffdf'; pc.lineWidth=Math.max(2,pieceCanvas.width/250);
      pc.strokeRect(x,y,w,h);
    }
  }
  function resetResults() { highlights=[]; $('resultsCard').classList.add('hidden'); if(reference) renderRef(); }
  function updateButtons() { $('match').disabled = !(reference && piece && selection && selection.w>10 && selection.h>10); $('clearSelection').disabled = !piece; }
  $('reference').addEventListener('change', async e => {
    try { reference = await readImage(e.target.files[0]); setCanvasSize(refCanvas,reference); $('refPlaceholder').classList.add('hidden'); $('refPreview').classList.remove('hidden'); resetResults(); renderRef(); status('Reference loaded. Now photograph a piece and select its printed centre.'); }
    catch(err) { status(err.message); } updateButtons();
  });
  async function setPiece(img) {
    piece=img; setCanvasSize(pieceCanvas,img,1000); selection=null; resetResults();
    $('piecePlaceholder').classList.add('hidden'); $('piecePreview').classList.remove('hidden');
    renderPiece(); updateButtons(); status('Drag a rectangle over the printed central area of the piece.');
  }
  $('pieceFile').addEventListener('change',async e => { try { await setPiece(await readImage(e.target.files[0])); } catch(err) { status(err.message); } });
  function pointerPosition(e) {
    const box=pieceCanvas.getBoundingClientRect();
    return {x:Math.max(0,Math.min(pieceCanvas.width,(e.clientX-box.left)*pieceCanvas.width/box.width)),y:Math.max(0,Math.min(pieceCanvas.height,(e.clientY-box.top)*pieceCanvas.height/box.height))};
  }
  pieceCanvas.addEventListener('pointerdown',e=>{if(!piece)return; e.preventDefault();pieceCanvas.setPointerCapture(e.pointerId);dragging=pointerPosition(e);selection={...dragging,w:0,h:0};renderPiece();});
  pieceCanvas.addEventListener('pointermove',e=>{if(!dragging)return;const p=pointerPosition(e);selection={x:Math.min(p.x,dragging.x),y:Math.min(p.y,dragging.y),w:Math.abs(p.x-dragging.x),h:Math.abs(p.y-dragging.y)};renderPiece();});
  function finishDrag() { if(!dragging)return; dragging=null; if(selection && (selection.w<10 || selection.h<10)) selection=null; resetResults(); renderPiece();updateButtons(); if(selection)status('Crop selected. Press Find this piece.'); }
  pieceCanvas.addEventListener('pointerup',finishDrag);pieceCanvas.addEventListener('pointercancel',finishDrag);
  $('clearSelection').addEventListener('click',()=>{selection=null;renderPiece();resetResults();updateButtons();status('Drag a new rectangle around the piece artwork.');});
  ['rows','cols'].forEach(id=>$(id).addEventListener('change',()=>{try{gridSize();resetResults();status('Grid updated. Run the match again.');}catch(err){status(err.message);}}));
  function stopCamera() { if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;} $('video').srcObject=null;$('video').classList.add('hidden');$('snap').disabled=true;$('stopCamera').disabled=true;$('startCamera').disabled=false; }
  $('startCamera').addEventListener('click',async()=>{
    if(!navigator.mediaDevices?.getUserMedia){status('Live camera is unavailable here. Use “choose / take a piece photo” instead.');return;}
    try { stopCamera();stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}});
      const video=$('video');video.srcObject=stream;video.classList.remove('hidden');await video.play();$('snap').disabled=false;$('stopCamera').disabled=false;$('startCamera').disabled=true;status('Camera ready. Hold the phone above the piece and take a photo.');
    } catch(err) {stopCamera();status('Camera unavailable: '+err.message+'. Try the file/photo option instead.');}
  });
  $('stopCamera').addEventListener('click',stopCamera);
  $('snap').addEventListener('click',async()=>{const video=$('video');if(!video.videoWidth)return status('Camera is not ready yet.');const c=document.createElement('canvas');c.width=video.videoWidth;c.height=video.videoHeight;c.getContext('2d').drawImage(video,0,0);await setPiece(c);stopCamera();});
  window.addEventListener('pagehide',stopCamera);
  // Extract an evenly sampled patch in the same 20x20 pixel coordinate system.
  const SIZE=20;
  function sample(source,sx,sy,sw,sh,rotation=0) {
    const c=document.createElement('canvas');c.width=SIZE;c.height=SIZE;const ctx=c.getContext('2d',{willReadFrequently:true});
    ctx.translate(SIZE/2,SIZE/2);ctx.rotate(rotation*Math.PI/180);
    ctx.drawImage(source,sx,sy,sw,sh,-SIZE/2,-SIZE/2,SIZE,SIZE);
    const data=ctx.getImageData(0,0,SIZE,SIZE).data, out=new Float32Array(SIZE*SIZE*3);
    for(let i=0;i<SIZE*SIZE;i++) {out[i*3]=data[i*4]/255;out[i*3+1]=data[i*4+1]/255;out[i*3+2]=data[i*4+2]/255;}
    return out;
  }
  function error(a,b) {
    // Compare local colour patterns, compensating for moderate lighting changes.
    let ar=0,ag=0,ab=0,br=0,bg=0,bb=0;
    for(let i=0;i<a.length;i+=3){ar+=a[i];ag+=a[i+1];ab+=a[i+2];br+=b[i];bg+=b[i+1];bb+=b[i+2];}
    const n=a.length/3;ar/=n;ag/=n;ab/=n;br/=n;bg/=n;bb/=n;
    let texture=0, colour=0, grad=0;
    for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++) {
      const k=(y*SIZE+x)*3;
      for(let z=0;z<3;z++) {
        const am=[ar,ag,ab][z],bm=[br,bg,bb][z];
        texture+=Math.abs((a[k+z]-am)-(b[k+z]-bm));
        colour+=Math.abs(a[k+z]-b[k+z]);
        if(x<SIZE-1)grad+=Math.abs((a[k+3+z]-a[k+z])-(b[k+3+z]-b[k+z]));
        if(y<SIZE-1)grad+=Math.abs((a[k+SIZE*3+z]-a[k+z])-(b[k+SIZE*3+z]-b[k+z]));
      }
    }
    return .50*texture/(n*3)+.35*colour/(n*3)+.15*grad/(n*6);
  }
  $('match').addEventListener('click',()=>{
    try {
      const {cols,rows}=gridSize();if(!reference||!piece||!selection)throw Error('Load both images and select a crop first.');
      status('Comparing piece colours and textures across the picture…');$('match').disabled=true;
      setTimeout(()=>{
        try {
          // Use the original unmarked reference, not the gridded preview.
          const src=document.createElement('canvas');src.width=refCanvas.width;src.height=refCanvas.height;src.getContext('2d').drawImage(reference,0,0,src.width,src.height);
          const psrc=document.createElement('canvas');psrc.width=pieceCanvas.width;psrc.height=pieceCanvas.height;psrc.getContext('2d').drawImage(piece,0,0,psrc.width,psrc.height);
          const {x,y,w,h}=selection;
          const pieceSamples=[0,90,180,270].map(rot=>sample(psrc,x,y,w,h,rot));
          const cw=src.width/cols,ch=src.height/rows, candidates=[];
          // A little tolerance for imperfect alignment of the actual die cut.
          for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
            let best=Infinity,bestRot=0;
            for(const inset of [.10,.20,.28]) {
              const sx=(col+inset)*cw,sy=(row+inset)*ch,sw=cw*(1-2*inset),sh=ch*(1-2*inset);
              const target=sample(src,sx,sy,sw,sh);
              for(let r=0;r<4;r++) {const score=error(pieceSamples[r],target);if(score<best){best=score;bestRot=r*90;}}
            }
            candidates.push({row,col,error:best,rotation:bestRot});
          }
          candidates.sort((a,b)=>a.error-b.error);
          highlights=candidates.slice(0,3);renderRef();
          const best=candidates[0], second=candidates[1];
          const separation=second ? (second.error-best.error)/Math.max(second.error,.001):0;
          const quality=Math.max(0,Math.min(100,Math.round(100*(1-best.error/.33))));
          const el=$('matches');el.replaceChildren();
          highlights.forEach((m,i)=>{
            const similarity=Math.max(0,Math.min(100,Math.round(100*(1-m.error/.33))));
            const box=document.createElement('div');box.className='match';
            const title=document.createElement('strong');title.textContent=`${i+1}. Row ${m.row+1}, column ${m.col+1}`;
            const meta=document.createElement('div');meta.textContent=`Similarity score: ${similarity}% · Rotate photo ${m.rotation}°`;
            const meter=document.createElement('div');meter.className='meter';const fill=document.createElement('div');fill.className='fill';fill.style.width=similarity+'%';meter.append(fill);
            box.append(title,meta,meter);el.append(box);
          });
          $('reliability').textContent=separation<.08 ? 'Low certainty: several locations look alike. Check all highlighted squares.' : separation<.2 ? 'Moderate distinction between the top two candidates. Verify visually.' : 'The best candidate stands out from the second, but this is not proof of an exact fit.';
          $('resultsCard').classList.remove('hidden');
          status(`Best suggestion: row ${best.row+1}, column ${best.col+1}. Similarity score ${quality}%.`);
          $('resultsCard').scrollIntoView({behavior:'smooth',block:'start'});
        } catch(err) {status('Matching failed: '+err.message);} finally {updateButtons();}
      },30);
    } catch(err){status(err.message);updateButtons();}
  });
})();
