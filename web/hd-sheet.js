'use strict';
// 추가 시트만 사용한다. 원작 216종·알은 기존 spriteFrameGeometry 경로를 유지한다.
(function (root) {
  function openMask(text, meta) {
    const data = atob(text);
    const byte = i => data.charCodeAt(i);
    const u16 = i => byte(i) | (byte(i+1)<<8);
    const {width:w, height:h, frames:n} = meta;
    if (data.slice(0,4) !== 'HDM1' || u16(4)!==w || u16(6)!==h || u16(8)!==n)
      throw new Error('판정표 규격 오류: '+meta.id);
    const cells = [];
    let offset = 10;
    for (let i=0; i<n; i++) {
      const left=byte(offset), top=byte(offset+1), right=byte(offset+2), bottom=byte(offset+3);
      const width=right-left, height=bottom-top;
      if (!(width>0 && height>0 && right<=w && bottom<=h)) throw new Error('판정표 좌표 오류: '+meta.id);
      offset += 4;
      cells.push({left, top, right, bottom, width, height, empty:false, offset});
      offset += Math.ceil(width*height/8);
    }
    if (offset!==data.length) throw new Error('판정표 길이 오류: '+meta.id);
    // 실제 조회한 칸만 기존 spriteHit 인터페이스로 풀고, 종이 해제되면 함께 회수한다.
    return frame => {
      const cell = cells[frame];
      if (!cell.alpha) {
        const alpha = new Uint8Array(w*h);
        let bit=0;
        for (let y=cell.top; y<cell.bottom; y++) {
          for (let x=cell.left; x<cell.right; x++,bit++) {
            alpha[y*w+x]=(byte(cell.offset+(bit>>3))>>(bit&7))&1;
          }
        }
        cell.alpha=alpha;
      }
      return cell;
    };
  }

  function load(meta) {
    const image = new Image();
    root.PixelScale?.markHD(image);
    const entry = {...meta, image};
    const script = document.createElement('script');
    script.src = 'assets/hd/masks/'+meta.id+'.js?v=hd-main1';
    script.onload = () => {
      try { entry.maskFrame=openMask(script.mask,meta); }
      catch (e) { console.warn(e); }
      finally { script.remove(); }
    };
    script.onerror = () => { script.remove(); console.warn('판정표 대신 축소 판정 사용', meta.id); };
    document.head.append(script);
    const url = 'assets/hd/'+meta.id+'.png?v=hd-main1';
    image.onerror = () => {
      image.onerror = () => { entry.failed = true; };
      image.src = url + '&retry=1';
    };
    image.src = url;
    return entry;
  }

  root.HdSheet = {load, openMask};
})(typeof window === 'undefined' ? globalThis : window);
