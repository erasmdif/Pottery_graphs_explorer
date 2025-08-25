(() => {
    const PERIOD_ORDER = ["LHIIIA1","LHIIIA2","LHIIIB","LHIIIB2"];
    const COLORS_PERIOD = {
      LHIIIA1: "hsl(220 90% 70%)",
      LHIIIA2: "hsl(265 75% 72%)",
      LHIIIB:  "hsl(165 60% 52%)",
      LHIIIB2: "hsl(20 85% 62%)"
    };
  
    const state = {
      rows: [],
      sites: [],
      periods: [],
      aggShapes: {},
      aggTypes: {},
      shapeToType: {},
      selectedPeriods: new Set(),
      groupBy: 'shape',
      mode: 'site-stacked',
      multiMode: 'compare',
      totalsStacked: true,
      percentMode: false,
      excludeZeroSites: true,
      filter: '',
      topN: 12,
      chart: null,
      trendCategory: null,
    };
  
    const qs  = sel => document.querySelector(sel);
    const qsa = sel => [...document.querySelectorAll(sel)];
    const norm = s => String(s||'').trim().replace(/\s+/g,' ');
    const isCore = h => ["shape","Shape","type","Type","period","Period"].includes(h);
    const number = v => { if(v==null) return 0; const s=String(v).trim(); if(!s||s.toLowerCase()==='null') return 0; const n=Number(s.replace(",", ".")); return Number.isFinite(n)?n:0; };
    const ensure = (o,k) => o[k]||(o[k]={});
    const sortPeriods = (a,b)=>{ const ia=PERIOD_ORDER.indexOf(a), ib=PERIOD_ORDER.indexOf(b); if(ia!==-1&&ib!==-1) return ia-ib; if(ia!==-1) return -1; if(ib!==-1) return 1; return a.localeCompare(b); };
    const siteMatchesFilter = (name) => !state.filter || name.toLowerCase().includes(state.filter.toLowerCase());
    const asPercent = (v,t)=> (!t?0:(v/t)*100);
  
    function hueFromString(str){ let h=0; for(let i=0;i<str.length;i++){ h=(h*31 + str.charCodeAt(i))>>>0; } return h % 360; }
    const typeHueCache = new Map();
    function hueForType(type){ if(!type) return 210; if(!typeHueCache.has(type)) typeHueCache.set(type,hueFromString(type)); return typeHueCache.get(type); }
    function colorForCategory(cat, idxWithinType=0){
      if(state.groupBy==='type'){
        const h = hueForType(cat);
        return `hsl(${h} 65% 60%)`;
      }
      const type = state.shapeToType[cat] || 'misc';
      const base = hueForType(type);
      const light = 55 + ((idxWithinType*10)%25);
      const sat   = 60 + ((idxWithinType*6)%20);
      return `hsl(${base} ${sat}% ${light}%)`;
    }
    const colorForSite = (site) => `hsl(${hueFromString(site)} 65% 55%)`;
  
    function getUniqueSites(headers){
      const siteHeaders = headers.filter(h=>!isCore(h)).map(norm).filter(Boolean);
      const uniq=[]; for(const h of siteHeaders){ if(!uniq.some(u=>u.toLowerCase()===h.toLowerCase())) uniq.push(h); }
      return uniq;
    }
  
    function aggregate(rows){
      state.aggShapes={}; state.aggTypes={}; state.shapeToType={};
      const periods=new Set();
      const headers=Object.keys(rows[0]||{}); state.sites=getUniqueSites(headers);
      for(const row of rows){
        const shape=norm(row.Shape ?? row.shape);
        const type =norm(row.type ?? row.Type) || shape;
        const period=norm(row.Period ?? row.period);
        if(!shape || !period) continue;
        state.shapeToType[shape]=type;
        periods.add(period);
  
        const siteTotals = Object.fromEntries(state.sites.map(s=>[s,0]));
        for(const key of Object.keys(row)){
          if(isCore(key)) continue;
          const label = state.sites.find(s => s.toLowerCase() === norm(key).toLowerCase());
          if(!label) continue;
          siteTotals[label] += number(row[key]);
        }
  
        const Pshape=ensure(state.aggShapes,period), Ptype=ensure(state.aggTypes,period);
        const S=ensure(Pshape,shape), T=ensure(Ptype,type);
        for(const site of state.sites){ S[site]=(S[site]||0)+siteTotals[site]; T[site]=(T[site]||0)+siteTotals[site]; }
      }
      state.periods=[...periods].sort(sortPeriods);
    }
  
    function buildPeriodChecks(){
      const box=qs('#periodsBox'); box.innerHTML='';
      for(const p of state.periods){
        const id=`p_${p}`;
        const label=document.createElement('label');
        label.innerHTML=`<input type="checkbox" id="${id}" data-period="${p}" checked> ${p}`;
        box.appendChild(label);
      }
      state.selectedPeriods=new Set(state.periods);
      qsa('#periodsBox input[type="checkbox"]').forEach(chk=>{
        chk.addEventListener('change',()=>{
          const p=chk.dataset.period;
          if(chk.checked) state.selectedPeriods.add(p); else state.selectedPeriods.delete(p);
          if(state.selectedPeriods.size===0){ state.selectedPeriods.add(p); chk.checked=true; }
          toggleTotalsStackedVisibility();
          render();
        });
      });
      toggleTotalsStackedVisibility();
    }
    const selectedPeriods = ()=>[...state.selectedPeriods];
    function toggleTotalsStackedVisibility(){
      const ctl=qs('#totalsStacked');
      const multi= state.selectedPeriods.size>1 && state.multiMode==='compare' && state.mode==='totals';
      ctl.disabled=!multi; ctl.parentElement.style.opacity=ctl.disabled?.45:1;
    }
  
    function topCategories(periods, group){
      const acc=new Map();
      for(const p of periods){
        const agg=(group==='shape'?state.aggShapes:state.aggTypes)[p]||{};
        for(const [cat,bySite] of Object.entries(agg)){
          const sum=Object.entries(bySite).filter(([s])=>siteMatchesFilter(s)).reduce((a,[,v])=>a+v,0);
          acc.set(cat,(acc.get(cat)||0)+sum);
        }
      }
      const arr=[...acc.entries()].sort((a,b)=>b[1]-a[1]);
      const top=arr.slice(0,state.topN).map(([c])=>c);
      const rest=new Set(arr.slice(state.topN).map(([c])=>c));
      return { top, rest };
    }
  
    function siteTotalsByPeriod(periods, group){
      const map={};
      for(const p of periods){
        const agg=(group==='shape'?state.aggShapes:state.aggTypes)[p]||{};
        const totals=Object.fromEntries(state.sites.filter(siteMatchesFilter).map(s=>[s,0]));
        for(const bySite of Object.values(agg)){ for(const s of Object.keys(totals)) totals[s]+= (bySite[s]||0); }
        map[p]=totals;
      }
      return map;
    }
  
    function activeSites(periods, group, consideredCats, multiMode){
      const sites=state.sites.filter(siteMatchesFilter);
      if(!state.excludeZeroSites) return sites;
      const aggGetter=(p)=> (group==='shape'?state.aggShapes:state.aggTypes)[p]||{};
      return sites.filter(site=>{
        let sum=0;
        if(multiMode==='compare'){
          for(const p of periods){
            const agg=aggGetter(p);
            if(consideredCats && consideredCats.length){
              for(const c of consideredCats) sum += (agg[c]?.[site]||0);
            } else {
              for(const bySite of Object.values(agg)) sum += (bySite[site]||0);
            }
          }
        } else {
          if(consideredCats && consideredCats.length){
            for(const c of consideredCats){ for(const p of periods) sum += (aggGetter(p)[c]?.[site]||0); }
          } else {
            for(const p of periods){ for(const bySite of Object.values(aggGetter(p))) sum += (bySite[site]||0); }
          }
        }
        return sum>0;
      });
    }
  
    // ---------- Dataset builders (invariati rispetto alla versione precedente) ----------
    function datasetsSiteStacked(){ /* ...identico alla versione precedente... */ /* START */ 
      const periods = selectedPeriods();
      const group = state.groupBy;
      const multi = periods.length>1;
      const { top, rest } = topCategories(periods, group);
      const labels = activeSites(periods, group, top, multi? state.multiMode : 'compare');
  
      if(!multi){
        const P = periods[0];
        const agg = (group==='shape'? state.aggShapes : state.aggTypes)[P] || {};
        const totals = siteTotalsByPeriod([P], group)[P];
        const perTypeIdx = {};
        const datasets = [];
        for(const cat of top){
          const bySite = agg[cat]||{};
          const type = (group==='shape') ? (state.shapeToType[cat]||'misc') : cat;
          const idx  = perTypeIdx[type] = (perTypeIdx[type]||0)+1;
          const values = labels.map(s=> bySite[s]||0);
          const data = state.percentMode ? labels.map(s=> asPercent(bySite[s]||0, totals[s]||0)) : values;
          datasets.push({ label:cat, data, backgroundColor: colorForCategory(cat, idx), borderColor:"rgba(15,23,42,.06)", borderWidth:1, borderSkipped:false, borderRadius:6, stack:'cat', barPercentage:.9, categoryPercentage:.8 });
        }
        if(rest.size && !state.percentMode){
          const restSum = Object.fromEntries(labels.map(s=>[s,0]));
          for(const [c, bySite] of Object.entries(agg)) if(rest.has(c)) for(const s of labels) restSum[s] += (bySite[s]||0);
          datasets.push({ label:'Other', data: labels.map(s=>restSum[s]||0), backgroundColor:'#e6eaf5', borderColor:"rgba(15,23,42,.06)", borderWidth:1, borderRadius:6, borderSkipped:false, stack:'cat' });
        }
        const unit = state.percentMode ? ' (%)' : '';
        return { labels, datasets, title:`Per sito · ${P} · ${group.toUpperCase()}${unit}` };
      }
  
      if(state.multiMode==='compare'){
        const datasets = periods.map(p=>{
          const agg = (group==='shape'? state.aggShapes : state.aggTypes)[p] || {};
          const totalBySite = Object.fromEntries(labels.map(s=>[s,0]));
          for(const bySite of Object.values(agg)) for(const s of labels) totalBySite[s] += (bySite[s]||0);
          return { label:p, data: labels.map(s=>totalBySite[s]), backgroundColor: COLORS_PERIOD[p]||`hsl(${hueFromString(p)} 65% 62%)`, borderColor:"rgba(15,23,42,.06)", borderWidth:1, borderRadius:6, borderSkipped:false, stack:'period', barPercentage:.9, categoryPercentage:.8 };
        });
        return { labels, datasets, title:`Per sito · MULTI-FASE · ${group.toUpperCase()}` };
      } else {
        const perTypeIdx = {};
        const totalsMapAll = siteTotalsByPeriod(periods, group);
        const datasets = [];
        for(const cat of top){
          const type = (group==='shape') ? (state.shapeToType[cat]||'misc') : cat;
          const idx  = perTypeIdx[type] = (perTypeIdx[type]||0)+1;
          const vals = labels.map(site=>{
            if(!state.percentMode){
              let s=0; for(const p of periods){ s += ((state[group==='shape'?'aggShapes':'aggTypes'][p]||{})[cat]?.[site]||0); }
              return s;
            } else {
              let sum=0, count=0;
              for(const p of periods){
                const base = ((state[group==='shape'?'aggShapes':'aggTypes'][p]||{})[cat]?.[site]||0);
                const denom = totalsMapAll[p][site]||0;
                if(denom>0){ sum += asPercent(base, denom); count++; }
              }
              return count? sum/count : 0;
            }
          });
          datasets.push({ label:cat, data:vals, backgroundColor: colorForCategory(cat, idx), borderColor:"rgba(15,23,42,.06)", borderWidth:1, borderRadius:6, borderSkipped:false, stack:'cat', barPercentage:.9, categoryPercentage:.8 });
        }
        const unit = state.percentMode ? ' (media % fasi)' : '';
        return { labels, datasets, title:`Per sito · MULTI-FASE (AGGREGATO) · ${group.toUpperCase()}${unit}` };
      }
    } /* END */
  
    function datasetsTotals(){ /* identico alla versione precedente */ /* START */
      const periods = selectedPeriods();
      const group = state.groupBy;
      const multi = periods.length>1;
      const { top, rest } = topCategories(periods, group);
      const sites = state.sites.filter(siteMatchesFilter);
  
      if(!multi){
        const P = periods[0];
        const agg = (group==='shape'? state.aggShapes : state.aggTypes)[P] || {};
        const totalsMap = siteTotalsByPeriod([P], group)[P];
        const perTypeIdx={};
        const labels=[...top];
        const vals = top.map(cat=>{
          const bySite=agg[cat]||{};
          if(!state.percentMode){
            return Object.entries(bySite).filter(([s])=>siteMatchesFilter(s)).reduce((a,[,v])=>a+v,0);
          } else {
            const arr = sites.map(s=> asPercent(bySite[s]||0, totalsMap[s]||0));
            return arr.length? arr.reduce((a,b)=>a+b,0)/arr.length : 0;
          }
        });
        const ds=[{
          label: group==='shape'?'Shape':'Type',
          data: vals,
          backgroundColor: labels.map(cat=>{
            const t=(group==='shape')?(state.shapeToType[cat]||'misc'):cat;
            const i=(perTypeIdx[t]= (perTypeIdx[t]||0)+1);
            return colorForCategory(cat,i);
          }),
          borderColor:"rgba(15,23,42,.06)", borderWidth:1, borderRadius:6, borderSkipped:false, barPercentage:.9, categoryPercentage:.8
        }];
        if(rest.size && !state.percentMode){
          labels.push('Other');
          const other = Object.entries(agg).filter(([c])=>rest.has(c))
            .reduce((a,[,bySite])=> a + Object.entries(bySite).filter(([s])=>siteMatchesFilter(s)).reduce((x,[,v])=>x+v,0), 0);
          ds[0].data.push(other); ds[0].backgroundColor.push('#e6eaf5');
        }
        const unit = state.percentMode ? ' (media % siti)' : '';
        return { labels, datasets: ds, title:`Totali · ${P} · ${group.toUpperCase()}${unit}`, stacked:false };
      }
  
      if(state.multiMode==='compare'){
        const totalsMapAll = siteTotalsByPeriod(periods, group);
        const datasets = periods.map(p=>{
          const agg=(group==='shape'? state.aggShapes : state.aggTypes)[p] || {};
          const vals = top.map(cat=>{
            const bySite=agg[cat]||{};
            if(!state.percentMode){
              return Object.entries(bySite).filter(([s])=>siteMatchesFilter(s)).reduce((a,[,v])=>a+v,0);
            } else {
              const arr = state.sites.filter(siteMatchesFilter).map(s=> asPercent(bySite[s]||0, totalsMapAll[p][s]||0));
              return arr.length? arr.reduce((a,b)=>a+b,0)/arr.length : 0;
            }
          });
          return {
            label:p, data: vals,
            backgroundColor: COLORS_PERIOD[p]||`hsl(${hueFromString(p)} 65% 62%)`,
            borderColor:"rgba(15,23,42,.06)", borderWidth:1, borderRadius:6, borderSkipped:false,
            stack: state.totalsStacked ? 'period' : undefined,
            barPercentage:.9, categoryPercentage:.8
          };
        });
        const unit = state.percentMode ? ' (media % siti)' : '';
        return { labels: top, datasets, title:`Totali · MULTI-FASE · ${group.toUpperCase()}${unit}`, stacked: state.totalsStacked };
      } else {
        const totalsMapAll = siteTotalsByPeriod(periods, group);
        const labels=[...top];
        const vals = top.map(cat=>{
          if(!state.percentMode){
            let s=0;
            for(const p of periods){ const agg=(group==='shape'?state.aggShapes:state.aggTypes)[p]||{}; s += Object.entries(agg[cat]||{}).filter(([si])=>siteMatchesFilter(si)).reduce((a,[,v])=>a+v,0); }
            return s;
          } else {
            const sitesF = state.sites.filter(siteMatchesFilter);
            let sum=0, count=0;
            for(const p of periods){
              const agg=(group==='shape'?state.aggShapes:state.aggTypes)[p]||{};
              const bySite=agg[cat]||{};
              for(const s of sitesF){
                const denom = totalsMapAll[p][s]||0;
                if(denom>0){ sum += asPercent(bySite[s]||0, denom); count++; }
              }
            }
            return count? sum/count : 0;
          }
        });
        const perTypeIdx={};
        const bg = labels.map(cat=>{
          const t=(group==='shape')?(state.shapeToType[cat]||'misc'):cat;
          const i=(perTypeIdx[t]= (perTypeIdx[t]||0)+1);
          return colorForCategory(cat,i);
        });
        const ds=[{ label:'Aggregato fasi', data:vals, backgroundColor:bg, borderColor:"rgba(15,23,42,.06)", borderWidth:1, borderRadius:6, borderSkipped:false, barPercentage:.9, categoryPercentage:.8 }];
        const unit = state.percentMode ? ' (media % fasi)' : '';
        return { labels, datasets: ds, title:`Totali · MULTI-FASE (AGGREGATO) · ${group.toUpperCase()}${unit}`, stacked:false };
      }
    }
  
    function datasetsScatter(){
      const periods=selectedPeriods();
      const group=state.groupBy;
      const multi = periods.length>1;
      const { top } = topCategories(periods, group);
      const totalsMapAll = siteTotalsByPeriod(periods, group);
  
      if(!multi || state.multiMode==='aggregate'){
        // dataset unico: aggregato (somma o media %)
        const sites = activeSites(periods, group, top, 'aggregate');
        let maxV = state.percentMode ? 100 : 0;
        if(!state.percentMode){
          for(const p of periods){
            const agg=(group==='shape'?state.aggShapes:state.aggTypes)[p]||{};
            for(const c of top){ for(const s of sites) maxV = Math.max(maxV, (agg[c]?.[s]||0) + 0); }
          }
        }
        const points=[];
        for(const [yi,cat] of top.entries()){
          for(const [xi,site] of sites.entries()){
            let v=0, count=0;
            if(!state.percentMode){
              for(const p of periods){ v += ((state[group==='shape'?'aggShapes':'aggTypes'][p]||{})[cat]?.[site]||0); }
            } else {
              for(const p of periods){
                const base=((state[group==='shape'?'aggShapes':'aggTypes'][p]||{})[cat]?.[site]||0);
                const denom=totalsMapAll[p][site]||0;
                if(denom>0){ v += asPercent(base, denom); count++; }
              }
              v = count? v/count : 0;
            }
            if(v>0) points.push({ x: xi, y: yi, r: (3+18*Math.sqrt((state.percentMode? (v/100) : (v/(maxV||1))))), v, site, cat });
          }
        }
        return {
          datasets: [{ label: state.percentMode?'Media % fasi':'Somma fasi', data: points, backgroundColor:'hsl(205 70% 55%)', parsing:false }],
          labelsX: sites, labelsY: top,
          title: `Dispersione · ${multi?'MULTI-FASE (AGGREGATO)':periods[0]} · ${group.toUpperCase()}${state.percentMode?' (%)':''}`
        };
      }
  
      // compare multi-fase: datasets per periodo
      const sites = activeSites(periods, group, top, 'compare');
      let maxV = state.percentMode ? 100 : 0;
      if(!state.percentMode){
        for(const p of periods){
          const agg=(group==='shape'?state.aggShapes:state.aggTypes)[p]||{};
          for(const c of top){ for(const s of sites) maxV=Math.max(maxV, (agg[c]?.[s]||0)); }
        }
      }
      const datasets = periods.map((p,pi)=>{
        const agg=(group==='shape'?state.aggShapes:state.aggTypes)[p]||{};
        const pts=[];
        for(const [yi,cat] of top.entries()){
          const bySite=agg[cat]||{};
          for(const [xi,site] of sites.entries()){
            const base=bySite[site]||0;
            const v= state.percentMode ? asPercent(base, totalsMapAll[p][site]||0) : base;
            if(v>0) pts.push({ x: xi, y: yi, r: 3+18*Math.sqrt((state.percentMode? (v/100):(v/(maxV||1)))), v });
          }
        }
        return { label:p, data:pts, backgroundColor:(COLORS_PERIOD[p]||`hsl(${hueFromString(p)} 65% 62%)`), parsing:false };
      });
      return { datasets, labelsX: sites, labelsY: top, title:`Dispersione · MULTI-FASE (CONFRONTO) · ${group.toUpperCase()}${state.percentMode?' (%)':''}` };
    }
  
    function datasetsHeatmap(){
      const periods=selectedPeriods();
      const group=state.groupBy;
      const multi = periods.length>1;
      const { top }=topCategories(periods, group);
      const totalsMapAll = siteTotalsByPeriod(periods, group);
  
      // Per robustezza usiamo scale lineari + indici numerici
      if(!multi || state.multiMode==='aggregate'){
        const sites = activeSites(periods, group, top, 'aggregate');
        let maxV = state.percentMode ? 100 : 0;
        const data=[];
        for(let yi=0; yi<top.length; yi++){
          for(let xi=0; xi<sites.length; xi++){
            let v=0, count=0;
            if(!state.percentMode){
              for(const p of periods){ v += ((state[group==='shape'?'aggShapes':'aggTypes'][p]||{})[top[yi]]?.[sites[xi]]||0); }
              maxV = Math.max(maxV, v);
            } else {
              for(const p of periods){
                const base=((state[group==='shape'?'aggShapes':'aggTypes'][p]||{})[top[yi]]?.[sites[xi]]||0);
                const denom=totalsMapAll[p][sites[xi]]||0;
                if(denom>0){ v += asPercent(base,denom); count++; }
              }
              v = count? v/count : 0;
            }
            data.push({ x: xi, y: yi, v });
          }
        }
        const color = (v)=>{ const t = state.percentMode ? (v/100) : (maxV? v/maxV : 0); const e = Math.sqrt(Math.min(1,Math.max(0,t))); const h=205-25*e, s=75-10*e, l=92-35*e; return `hsl(${h} ${s}% ${l}%)`; };
        const dataset=[{
          label: state.percentMode ? 'Media % su fasi' : 'Somma su fasi',
          data, parsing:false,
          backgroundColor:(ctx)=>color(ctx.raw.v||0),
          borderWidth:1, borderColor:'rgba(15,23,42,.06)',
          width: ({chart}) => { const a=chart?.chartArea; if(!a) return 18; return (a.width/Math.max(1,sites.length))-2; },
          height:({chart}) => { const a=chart?.chartArea; if(!a) return 18; return (a.height/Math.max(1,top.length))-2; }
        }];
        return { dataset, labelsX: sites, labelsY: top, title:`Heatmap · ${multi?'MULTI-FASE (AGGREGATO)':periods[0]} · ${group.toUpperCase()}${state.percentMode?' (media %)':''}` };
      }
  
      // compare: un dataset per periodo (overlay)
      const sites = activeSites(periods, group, top, 'compare');
      const mkColor = p => (v)=>{ const t=(state.percentMode?(v/100):(v/100)); const a = 0.15 + 0.5*Math.sqrt(Math.min(1,Math.max(0,t))); return `${(COLORS_PERIOD[p]||`hsl(${hueFromString(p)} 65% 62%)`).replace('hsl','hsla').replace(')',`, ${a})`)}`; };
      const datasets = periods.map(p=>{
        const agg=(group==='shape'?state.aggShapes:state.aggTypes)[p]||{};
        const data=[];
        for(let yi=0; yi<top.length; yi++){
          const bySite=agg[top[yi]]||{};
          for(let xi=0; xi<sites.length; xi++){
            const base = bySite[sites[xi]]||0;
            const v = state.percentMode? asPercent(base, (siteTotalsByPeriod([p],group)[p][sites[xi]]||0)) : base;
            if(v>0) data.push({ x: xi, y: yi, v });
          }
        }
        return {
          label:p, data, parsing:false,
          backgroundColor:(ctx)=> mkColor(p)(ctx.raw.v||0),
          borderWidth:1, borderColor:'rgba(15,23,42,.08)',
          width: ({chart}) => { const a=chart?.chartArea; if(!a) return 18; return (a.width/Math.max(1,sites.length))-3; },
          height:({chart}) => { const a=chart?.chartArea; if(!a) return 18; return (a.height/Math.max(1,top.length))-3; }
        };
      });
      return { dataset: datasets, labelsX: sites, labelsY: top, title:`Heatmap · MULTI-FASE (CONFRONTO) · ${group.toUpperCase()}${state.percentMode?' (%)':''}` };
    }
  
    // Trend: linee multi-fase per una categoria (shape/type)
    function buildTrendCategoryList(){
      const periods = selectedPeriods();
      const group = state.groupBy;
      const acc = new Set();
      for(const p of periods){
        const agg=(group==='shape'?state.aggShapes:state.aggTypes)[p]||{};
        for(const c of Object.keys(agg)) acc.add(c);
      }
      const list = [...acc].sort((a,b)=>a.localeCompare(b));
      const sel = qs('#categorySelect'); sel.innerHTML='';
      for(const c of list){ const o=document.createElement('option'); o.value=c; o.textContent=c; sel.appendChild(o); }
      if(!state.trendCategory || !acc.has(state.trendCategory)) state.trendCategory = list[0] || null;
      sel.value = state.trendCategory || '';
      qs('#trendControls').style.display = (state.mode==='trend') ? 'flex' : 'none';
    }
  
    function datasetsTrend(){
      const group = state.groupBy;
      const cat = state.trendCategory;
      const periods = selectedPeriods().sort(sortPeriods);
      const totalsMapAll = siteTotalsByPeriod(periods, group);
      const sites = activeSites(periods, group, [cat], 'compare'); // se il cat è zero ovunque, il sito sparisce
  
      const datasets = sites.map(site=>{
        const data = periods.map(p=>{
          const base = ((state[group==='shape'?'aggShapes':'aggTypes'][p]||{})[cat]?.[site]||0);
          return state.percentMode ? asPercent(base, totalsMapAll[p][site]||0) : base;
        });
        return {
          label: site,
          data,
          borderColor: colorForSite(site),
          backgroundColor: colorForSite(site),
          tension: .3,
          fill: false,
          pointRadius: 3,
          pointHoverRadius: 4
        };
      });
      const unit = state.percentMode ? ' (%)' : '';
      return { labels: periods, datasets, title:`Trend · ${cat} · ${group.toUpperCase()}${unit}` };
    }
  
    // ---- Render ----
    function render(){
      if(!state.periods.length) return;
  
      // Gestisci UI “trend”
      if(state.mode==='trend') buildTrendCategoryList();
      else qs('#trendControls').style.display='none';
  
      if(state.chart){ state.chart.destroy(); }
      const ctx = qs('#chart').getContext('2d');
  
      let cfg, title='';
      if(state.mode==='site-stacked'){
        const { labels, datasets, title:t } = datasetsSiteStacked(); title=t;
        cfg = {
          type:'bar',
          data:{ labels, datasets },
          options:{
            responsive:true, maintainAspectRatio:false, animation:{ duration:350, easing:'easeOutCubic' },
            plugins:{ legend:{ display:true }, tooltip:{ mode:'index', intersect:false } },
            scales:{
              x:{ stacked:true, ticks:{ color:'#334155' }, grid:{ color:'#eef2f7' } },
              y:{ stacked:true, beginAtZero:true, ticks:{ color:'#334155' }, grid:{ color:'#eef2f7' } }
            }
          }
        };
      } else if(state.mode==='totals'){
        const pack = datasetsTotals(); const { labels, datasets, title:t, stacked } = pack; title=t;
        const doStack = (state.selectedPeriods.size>1 && state.multiMode==='compare' && stacked);
        cfg = {
          type:'bar', data:{ labels, datasets },
          options:{
            responsive:true, maintainAspectRatio:false, animation:{ duration:350, easing:'easeOutCubic' },
            plugins:{ legend:{ display:true }, tooltip:{ mode:'index', intersect:false } },
            scales:{
              x:{ stacked:doStack, ticks:{ color:'#334155' }, grid:{ color:'#eef2f7' } },
              y:{ stacked:doStack, beginAtZero:true, ticks:{ color:'#334155' }, grid:{ color:'#eef2f7' } }
            }
          }
        };
      } else if(state.mode==='scatter'){
        const { datasets, labelsX, labelsY, title:t } = datasetsScatter(); title=t;
        cfg = {
          type:'bubble', data:{ datasets },
          options:{
            responsive:true, maintainAspectRatio:false, animation:{ duration:350, easing:'easeOutCubic' },
            plugins:{ legend:{ display:true }, tooltip:{ callbacks:{ label:(c)=>`${labelsY[c.raw.y]} @ ${labelsX[c.raw.x]}: ${Math.round(c.raw.v*10)/10}${state.percentMode?'%':''}` } } },
            scales:{
              x:{ type:'category', labels: labelsX, ticks:{ color:'#334155', maxRotation:45, autoSkip:false }, grid:{ color:'#eef2f7' } },
              y:{ type:'category', labels: labelsY, ticks:{ color:'#334155' }, grid:{ color:'#eef2f7' } }
            }
          }
        };
      } else if(state.mode==='heatmap'){
        const { dataset, labelsX, labelsY, title:t } = datasetsHeatmap(); title=t;
        cfg = {
          type:'matrix',
          data:{ datasets: Array.isArray(dataset)? dataset : [dataset] },
          options:{
            responsive:true, maintainAspectRatio:false, animation:{ duration:350, easing:'easeOutCubic' },
            plugins:{ legend:{ display:true }, tooltip:{ callbacks:{ label:(c)=> `${labelsY[c.raw.y]} @ ${labelsX[c.raw.x]}: ${Math.round(c.raw.v*10)/10}${state.percentMode?'%':''}` } } },
            scales:{
              x:{ type:'linear', min:-0.5, max:labelsX.length-0.5,
                  ticks:{ color:'#334155', callback:(v)=> Number.isInteger(v) && labelsX[v]!==undefined ? labelsX[v] : '' },
                  grid:{ color:'#eef2f7' } },
              y:{ type:'linear', min:-0.5, max:labelsY.length-0.5, reverse:true,
                  ticks:{ color:'#334155', callback:(v)=> Number.isInteger(v) && labelsY[v]!==undefined ? labelsY[v] : '' },
                  grid:{ color:'#eef2f7' } }
            }
          }
        };
      } else { // trend
        const { labels, datasets, title:t } = datasetsTrend(); title=t;
        cfg = {
          type:'line',
          data:{ labels, datasets },
          options:{
            responsive:true, maintainAspectRatio:false,
            animation:{ duration:350, easing:'easeOutCubic' },
            plugins:{ legend:{ display:true } },
            scales:{
              x:{ ticks:{ color:'#334155' }, grid:{ color:'#eef2f7' } },
              y:{ beginAtZero:true, ticks:{ color:'#334155' }, grid:{ color:'#eef2f7' } }
            },
            elements:{ line:{ borderWidth:2 }, point:{ borderWidth:0 } }
          }
        };
      }
  
      state.chart = new Chart(ctx, cfg);
      qs('#chartTitle').textContent = title;
      updateLegend();
      refreshKPI();
    }
  
    function updateLegend(){ /* identico a prima */ /* ... */ }
    function refreshKPI(){ /* identico a prima */ /* ... */ }
  
    function downloadPNG(){ /* identico a prima */ /* ... */ }
    function toCSV(rows){ const esc=v=>`"${String(v).replaceAll('"','""')}"`; return rows.map(r=>r.map(esc).join(',')).join('\n'); }
    function buildCSV(){ /* identico a prima */ /* ... */ }
    function downloadCSV(){ /* identico a prima */ /* ... */ }
  
    // ---------- AUTO-SCAN CARTELLA data/ ----------
    function meta(name){ return document.querySelector(`meta[name="${name}"]`)?.content?.trim(); }
  
    function inferGhInfo(){
      const ownerM = meta('gh-owner');
      const repoM  = meta('gh-repo');
      const branchM= meta('gh-branch') || 'main';
      if(ownerM && repoM) return { owner: ownerM, repo: repoM, branch: branchM };
  
      // Prova a dedurre da URL tipo user.github.io/repo
      const host = location.hostname;            // es. myuser.github.io
      const parts = location.pathname.split('/').filter(Boolean); // es. ['my-repo', 'index.html']
      if(host.endsWith('github.io')){
        const owner = host.split('.')[0];
        const repo  = parts[0] || `${owner}.github.io`; // sito utente/org
        return { owner, repo, branch: 'main' };
      }
      // Custom domain: non deducibile senza meta
      return null;
    }
  
    async function scanDataFolder(){
      const sel = qs('#dataSelect');
      sel.innerHTML = '<option>Caricamento…</option>'; sel.disabled=true;
  
      // 1) Prova data/_list.json
      try{
        const r = await fetch('data/_list.json', { cache:'no-cache' });
        if(r.ok){
          const list = await r.json();
          sel.innerHTML = '';
          for(const name of list){
            if(!/\.csv$/i.test(name)) continue;
            const opt=document.createElement('option');
            opt.value=name; opt.textContent=name;
            sel.appendChild(opt);
          }
          sel.disabled = sel.options.length===0;
          if(sel.options.length===0) sel.innerHTML='<option>Nessun CSV in _list.json</option>';
          return;
        }
      }catch{}
  
      // 2) Fallback: GitHub Contents API
      const gh = inferGhInfo();
      if(!gh){
        sel.innerHTML = '<option>Impossibile dedurre il repo (aggiungi meta gh-owner/gh-repo)</option>';
        return;
      }
      try{
        const url = `https://api.github.com/repos/${gh.owner}/${gh.repo}/contents/data${gh.branch ? `?ref=${encodeURIComponent(gh.branch)}` : ''}`;
        const resp = await fetch(url, { headers: { 'Accept': 'application/vnd.github+json' } });
        if(!resp.ok) throw new Error('GitHub API error');
        const items = await resp.json(); // array
        const files = (Array.isArray(items)? items : []).filter(it => it.type==='file' && /\.csv$/i.test(it.name));
        sel.innerHTML='';
        for(const f of files){
          const opt=document.createElement('option');
          opt.value=f.name;
          opt.textContent=f.name;
          opt.dataset.url = f.download_url || f.html_url;
          sel.appendChild(opt);
        }
        sel.disabled = sel.options.length===0;
        if(sel.options.length===0) sel.innerHTML='<option>Nessun CSV in data/</option>';
      }catch(err){
        sel.innerHTML = '<option>Errore GitHub API</option>';
      }
    }
  
    async function loadFromDataSelect(){
      const sel = qs('#dataSelect');
      const name = sel.value;
      if(!name || sel.disabled) return;
      const url = sel.selectedOptions[0]?.dataset?.url || `data/${name}`;
      try{
        const r = await fetch(url, { cache:'no-cache' });
        if(!r.ok) throw new Error('CSV non trovato');
        const text = await r.text();
        loadFromText(text);
      }catch(err){
        alert('Errore nel caricamento del CSV selezionato.');
      }
    }
  
    // ---------- IO base ----------
    function onDataLoaded(rows){
      if(!rows || !rows.length){ alert('CSV vuoto o non valido.'); return; }
      state.rows = rows; aggregate(rows); buildPeriodChecks(); render();
    }
    function loadFromText(text){
      const parsed=Papa.parse(text,{header:true, skipEmptyLines:'greedy'});
      const rows=parsed.data.filter(r=>Object.keys(r).length>0);
      onDataLoaded(rows);
    }
  
    // ---------- Bind ----------
    function bind(){
      qs('#file').addEventListener('change', e=>{ const f=e.target.files?.[0]; if(!f) return; const rd=new FileReader(); rd.onload=ev=>loadFromText(ev.target.result); rd.readAsText(f); });
  
      qs('#scanDataBtn').addEventListener('click', scanDataFolder);
      qs('#dataSelect').addEventListener('change', loadFromDataSelect);
  
      qsa('input[name="groupBy"]').forEach(r=> r.addEventListener('change', e=>{ state.groupBy=e.target.value; render(); }));
      qs('#percentMode').addEventListener('change', e=>{ state.percentMode=e.target.checked; render(); });
      qs('#excludeZeroSites').addEventListener('change', e=>{ state.excludeZeroSites=e.target.checked; render(); });
  
      qs('#mode').addEventListener('change', e=>{ state.mode=e.target.value; render(); });
      qs('#multiMode').addEventListener('change', e=>{ state.multiMode=e.target.value; toggleTotalsStackedVisibility(); render(); });
      qs('#totalsStacked').addEventListener('change', e=>{ state.totalsStacked=e.target.checked; if(state.mode==='totals') render(); });
  
      qs('#siteFilter').addEventListener('input', e=>{ state.filter=e.target.value; render(); });
      qs('#topN').addEventListener('input', e=>{ state.topN=Number(e.target.value); qs('#topNVal').textContent=state.topN; render(); });
  
      qs('#categorySelect').addEventListener('change', e=>{ state.trendCategory=e.target.value; render(); });
  
      qs('#btnPng').addEventListener('click', downloadPNG);
      qs('#btnCsv').addEventListener('click', downloadCSV);
    }
  
    bind();
  })();
  
  