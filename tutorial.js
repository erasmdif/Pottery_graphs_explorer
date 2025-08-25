export class Tutorial {
    constructor(opts = {}) {
      this.opts = Object.assign(
        {
          autoStart: true,
          getPath: (p) => p, // opzionale: risoluzione percorsi immagini
          steps: null,       // se vuoi passare step custom
        },
        opts
      );
  
      this.steps = this.opts.steps || this.defaultSteps();
      this.currentStep = 0;
  
      this.createUI();
      this.bindGlobal();
  
      if (this.opts.autoStart) this.start();
    }
  
    // --------- STEP DI DEFAULT (adattati alla tua UI) ----------
    defaultSteps() {
      return [
        {
          title: "Benvenuto!",
          content:
            `Questa interfaccia visualizza la presenza di <strong>shape/type</strong> per sito e per fase.<br>
             Carica un CSV oppure seleziona un dataset da <code>data/</code>. Ricorda: <em>shape + period</em> è la chiave univoca.`,
          target: null,
          position: "center"
        },
        {
          title: "Scegli i dati",
          content:
            `Puoi <strong>caricare un CSV</strong> dal tuo computer. Le intestazioni sito con lo stesso nome vengono unificate automaticamente.`,
          target: "#file",
          position: "right"
        },
        {
          title: "Selettore da cartella <code>data/</code>",
          content:
            `Clicca “Aggiorna elenco” per leggere i CSV dalla cartella <code>data/</code> del repository (via GitHub API) e poi seleziona un file dall’elenco.`,
          target: "#scanDataBtn",
          position: "right"
        },
        {
          title: "Seleziona le fasi",
          content:
            `Attiva una o più fasi. In multi-fase puoi scegliere tra <em>Confronto</em> o <em>Aggrega</em> (vedi sotto).`,
          target: "#periodsBox",
          position: "right"
        },
        {
          title: "Raggruppa per",
          content:
            `Passa da <strong>Shape</strong> a <strong>Type</strong>. I colori restano coerenti: gli <em>shape</em> dello stesso <em>type</em> condividono una famiglia cromatica.`,
          target: "input[name='groupBy']",
          position: "right"
        },
        {
          title: "Percentuali & Siti vuoti",
          content:
            `Con <strong>Percentuali per sito</strong> ogni valore è normalizzato sul totale del sito <em>per quella fase</em>.<br>
             Con <strong>Escludi siti senza attestazioni</strong> i siti con 0 nelle fasi correnti non compaiono nei grafici.`,
          target: "#percentMode",
          position: "right"
        },
        {
          title: "Modalità grafico",
          content:
            `Scegli tra <em>barre impilate</em>, <em>totali</em>, <em>dispersione</em>, <em>heatmap</em> o <em>trend</em> (linee multi-fase su una categoria).`,
          target: "#mode",
          position: "right"
        },
        {
          title: "Multi-fase: Confronto vs Aggrega",
          content:
            `<strong>Confronto fasi</strong>: confronta i periodi come serie separate.<br>
             <strong>Aggrega per categoria</strong>: somma (o media %) delle fasi selezionate in un’unica barra/heatmap.<br>
             Per i “Totali”, puoi scegliere barre affiancate o impilate.`,
          target: "#multiMode",
          position: "right"
        },
        {
          title: "Trend (linee)",
          content:
            `In modalità <em>Trend</em>, scegli una <strong>categoria</strong> (shape o type) e vedi l’evoluzione tra fasi per ogni sito (linea = sito).`,
          target: "#trendControls",
          position: "left"
        },
        {
          title: "Filtra siti",
          content:
            `Filtra per nome (corrispondenza parziale). Utile su dataset con molti siti.`,
          target: "#siteFilter",
          position: "bottom"
        },
        {
          title: "Top categorie",
          content:
            `Limita il numero di categorie mostrate. Il resto confluisce in “Other” (solo in valori assoluti).`,
          target: "#topN",
          position: "bottom"
        },
        {
          title: "Esporta i risultati",
          content:
            `Scarica il grafico come <strong>PNG</strong> o i dati aggregati come <strong>CSV</strong>. Il CSV rispetta modalità e filtri correnti.`,
          target: "#btnPng",
          position: "top"
        },
        {
          title: "Grafico & legenda",
          content:
            `Passando il mouse vedi i dettagli (tooltips). La legenda qui a lato mostra le serie/categorie correnti.`,
          target: "#chart",
          position: "left",
          image: "images/tutorial/chart.png"
        }
      ];
    }
  
    // --------- UI & BINDING ----------
    createUI() {
      // overlay
      this.overlay = document.createElement('div');
      this.overlay.className = 'tutorial-overlay';
  
      // highlight
      this.highlight = document.createElement('div');
      this.highlight.className = 'tutorial-highlight';
  
      // box
      this.box = document.createElement('div');
      this.box.className = 'tutorial-box';
  
      this.titleEl = document.createElement('h3');
      this.titleEl.className = 'tutorial-title';
  
      this.contentEl = document.createElement('div');
      this.contentEl.className = 'tutorial-content';
  
      this.imageEl = document.createElement('img');
      this.imageEl.className = 'tutorial-image';
  
      // nav
      this.nav = document.createElement('div');
      this.nav.className = 'tutorial-nav';
  
      this.prevBtn = document.createElement('button');
      this.prevBtn.className = 'tutorial-button tutorial-prev';
      this.prevBtn.innerHTML = '&larr; Indietro';
      this.prevBtn.addEventListener('click', () => this.prev());
  
      this.nextBtn = document.createElement('button');
      this.nextBtn.className = 'tutorial-button tutorial-next';
      this.nextBtn.textContent = 'Avanti →';
      this.nextBtn.addEventListener('click', () => this.next());
  
      this.closeBtn = document.createElement('button');
      this.closeBtn.className = 'tutorial-button tutorial-close';
      this.closeBtn.textContent = 'Chiudi';
      this.closeBtn.addEventListener('click', () => this.close());
  
      this.nav.appendChild(this.prevBtn);
      this.nav.appendChild(this.nextBtn);
      this.nav.appendChild(this.closeBtn);
  
      this.box.appendChild(this.titleEl);
      this.box.appendChild(this.contentEl);
      this.box.appendChild(this.imageEl);
      this.box.appendChild(this.nav);
    }
  
    bindGlobal() {
      this._onKey = (e) => {
        if (e.key === 'ArrowRight') this.next();
        else if (e.key === 'ArrowLeft') this.prev();
        else if (e.key === 'Escape') this.close();
      };
      this._onScrollOrResize = () => this.reposition();
  
      // opzionale: click overlay → avanti
      this.overlay?.addEventListener('click', () => this.next());
    }
  
    start() {
      document.body.appendChild(this.overlay);
      document.body.appendChild(this.highlight);
      document.body.appendChild(this.box);
      document.addEventListener('keydown', this._onKey);
      window.addEventListener('resize', this._onScrollOrResize, { passive: true });
      window.addEventListener('scroll', this._onScrollOrResize, { passive: true });
  
      this.show(0);
    }
  
    // API comode
    next() {
      if (this.currentStep < this.steps.length - 1) {
        this.show(this.currentStep + 1);
      } else {
        this.close();
      }
    }
    prev() {
      if (this.currentStep > 0) this.show(this.currentStep - 1);
    }
  
    close() {
      this.overlay.style.opacity = '0';
      this.highlight.style.opacity = '0';
      this.box.style.opacity = '0';
      setTimeout(() => {
        this.overlay.remove();
        this.highlight.remove();
        this.box.remove();
        document.removeEventListener('keydown', this._onKey);
        window.removeEventListener('resize', this._onScrollOrResize);
        window.removeEventListener('scroll', this._onScrollOrResize);
      }, 250);
    }
  
    // --------- RENDER DI UNO STEP ----------
    show(i) {
      this.currentStep = i;
      const step = this.steps[i];
  
      // contenuti
      this.titleEl.textContent = step.title || '';
      this.contentEl.innerHTML = step.content || '';
  
      // immagine
      if (step.image) {
        this.imageEl.src = this.opts.getPath(step.image);
        this.imageEl.style.display = 'block';
      } else {
        this.imageEl.style.display = 'none';
      }
  
      // posizionamento box
      this.positionBox(step.position);
  
      // highlight target
      this.targetSelector = step.target || null;
      if (this.targetSelector) {
        const el = document.querySelector(this.targetSelector);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(() => this.highlightElement(el), 350);
        } else {
          this.hideHighlight();
        }
      } else {
        this.hideHighlight();
      }
  
      // bottoni
      this.prevBtn.disabled = i === 0;
      this.nextBtn.textContent = i === this.steps.length - 1 ? 'Fine' : 'Avanti →';
    }
  
    positionBox(pos = 'center') {
      const b = this.box.style;
      b.top = ''; b.left = ''; b.right = ''; b.bottom = ''; b.transform = '';
  
      switch (pos) {
        case 'top':
          b.top = '20px'; b.left = '50%'; b.transform = 'translateX(-50%)';
          break;
        case 'right':
          b.top = '50%'; b.right = '20px'; b.transform = 'translateY(-50%)';
          break;
        case 'left':
          b.top = '50%'; b.left = '20px'; b.transform = 'translateY(-50%)';
          break;
        case 'bottom':
          b.bottom = '20px'; b.left = '50%'; b.transform = 'translateX(-50%)';
          break;
        case 'center':
        default:
          b.top = '50%'; b.left = '50%'; b.transform = 'translate(-50%,-50%)';
      }
    }
  
    highlightElement(el) {
      const r = el.getBoundingClientRect();
      const h = this.highlight.style;
      h.width = `${r.width + 20}px`;
      h.height = `${r.height + 20}px`;
      h.top = `${r.top + window.scrollY - 10}px`;
      h.left = `${r.left + window.scrollX - 10}px`;
      h.opacity = '1';
  
      // freccia orientata verso il box
      const tR = this.box.getBoundingClientRect();
      this.highlight.className = 'tutorial-highlight';
      if (tR.left > r.right) this.highlight.classList.add('arrow-right');
      else if (tR.right < r.left) this.highlight.classList.add('arrow-left');
      else if (tR.top > r.bottom) this.highlight.classList.add('arrow-bottom');
      else this.highlight.classList.add('arrow-top');
    }
  
    hideHighlight() { this.highlight.style.opacity = '0'; }
  
    reposition() {
      if (!this.targetSelector) return;
      const el = document.querySelector(this.targetSelector);
      if (!el) return;
      this.highlightElement(el);
    }
  }
  