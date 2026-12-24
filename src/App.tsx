import {ObsidianBridge} from './components/obsidian';
import React, { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback } from 'react';
import {
    Square, Circle, ZoomIn, ZoomOut, Trash2, Grip, Sun, Moon,
    Activity, Users, Plus, Settings,
    LayoutGrid, Heart,
    Scan, MousePointer2, Edit3, X, Download, Waypoints, ChevronDown,
    AlignJustify, CircleDashed, FileText, Search, RotateCcw, RotateCw,
    Filter, SortAsc, Tag, HelpCircle,
    Target, Grid3X3, TrendingUp, Image as ImageIcon, FileImage, Check, Info,
    Cloud, CloudOff, RefreshCw, Network, UserPlus, GitBranch, ArrowDownToLine, ArrowUpToLine, StickyNote, Maximize, Minimize, Copy, Baby, Shapes, Boxes, Menu, Send, ScanLine, AlignHorizontalSpaceAround, CircleDot, Eye, EyeOff, ListOrdered // <--- Network aggiunto qui
} from 'lucide-react';
import { StatusBar } from '@capacitor/status-bar';
import { App as CapacitorApp } from '@capacitor/app';

// Firebase Imports
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, signInWithCustomToken } from 'firebase/auth';
import { getFirestore, collection, doc, setDoc, deleteDoc, query, onSnapshot } from 'firebase/firestore';

// --- MODULI ESTRATTI (refactoring) ---
import { BASE_REL_CONFIG, RELATION_CATEGORIES } from './config/relationships';
import type { CategoryDef } from './config/categories';
import { ICON_MAP, DEFAULT_CATEGORIES, withCategory } from './config/categories';
import { CategoryModal } from './components/categorie';
import { NOTE_BG_PALETTES, NOTE_TEXT_COLORS, NOTE_FONTS, PRESET_THEMES } from './config/themes';
import { tinta, varsTema, copiaTemaInSvg, notaInTestoSvg } from './utils/tema';
import { GRID_SIZE, SNAP_SIZE, CANVAS_SIZE, CENTER_POS, NODE_WIDTH, NODE_HEIGHT, MARRIAGE_BAR_Y } from './config/constants';
import type { Gender, GenNode, RelationEdge, NodeGroup, CustomPreset, GenogramMeta, StickyNoteData, StructuralMap, LifeCycle, ReportOptions } from './types';
import { calculateAge, calculateAgeAtDeath, extractYear, ageToBirthYear } from './utils/dates';
import { generateId, findMarriageEdge } from './utils/genogram';
import { computeGenogramLayout } from './layout/autoLayout';
import { declutterLayout } from './layout/declutter';
import { CircumplexChart, CircumplexGlyph } from './components/circumplex';
import type { CircumplexColori } from './components/circumplex';
import { VALORI_INIZIALI, livelloCoesione, livelloFlessibilita, tipoSistema, descriviCircumplex, clamp100 } from './utils/circumplex';
import type { CircumplexValues } from './utils/circumplex';
import { svgCircumplexSingolo, svgCircumplexTutti, scaricaSvg, scaricaPng, fontTestoCanvas, nomeFileCircumplex } from './utils/circumplexExport';
import { nodeFootprint } from './utils/footprint';
import { inlineTextStyles, embedFonts } from './utils/exportStyle';
import { anonimizzaSvg, pseudonimi, testoLiberoVisibile, CHIAVE_ANONIMO, leggiAnonimo } from './utils/anonimizza';
import { getEntityCenter, getClosestPointOnPolygon, getPointOnOrganicPerimeter, getGroupGeometry, getZigZagPath } from './utils/geometry';
import { Legend, RelationshipSelector, ConnectionLine, isFreeRelation, NodeShape, SelectionTransformer, StickyNoteShape } from './components/canvas';
import { QuickRelMenu, PalettePicker, NotesPanel, ThemeSelector, StickyNotePropertiesPanel, Campo, CampoNascita } from './components/panels';
import { ReportModal, SettingsModal, InstructionsModal, StyleDesignerModal, ReportConfigModal } from './components/modals';
import { parseFirebaseConfig } from './services/firebase';
import { useGenogramHistory } from './hooks/useHistory';
import { useAutosave } from './hooks/useAutosave';
import { usePinchZoom } from './hooks/useZoomPan';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useCanvasInteraction } from './hooks/useCanvasInteraction';
import { MinuchinManager, MinuchinOverlay, mapToSvgString } from './components/minuchin';
import { LifeCyclePanel } from './components/lifeCycle';
import { trovaCiclo } from './utils/lifeCycles';
import type { SoggettoCiclo } from './utils/lifeCycles';
import { documentoCicloHtml, sezioneCicliHtml } from './utils/lifeCycleReport';
import { PeopleListPanel, describePerson } from './components/peopleList';
import type { ImportedPerson, ImportedLink } from './components/imageImportModal';
import { ImageImportModal } from './components/imageImportModal';
import { readLocalIndex, readFullGenogram, removeLocalGenogram, persistImportedLocally, downloadJsonFile, saveDraftAndIndex } from './services/storage';
import { pontePossibile, inviaAPsyDiary, richiestaDaPsyDiary, rispondi, rinuncia, riceviDaPsyDiary, type RichiestaPsyDiary } from './services/psydiary';
import { ScegliPerPsyDiary, AvvisoPonte } from './components/ponte';




// Lato dell'icona del circonflesso sul canvas
const GLYPH_SIZE = 32;
// Posizione (angolo in alto a sinistra) dell'icona. Senza posizione scelta: a destra dell'etichetta se c'è,
// altrimenti SOPRA il contorno — mai sui membri, che era il difetto del vecchio ancoraggio all'etichetta.
const glyphPosOf = (g: NodeGroup, geom: NonNullable<ReturnType<typeof getGroupGeometry>>) => {
    if (g.glyphPos) return g.glyphPos;
    if (g.showLabel !== false) {
        const lx = g.labelPos ? g.labelPos.x : geom.top.x;
        const ly = g.labelPos ? g.labelPos.y : geom.top.y - 20;
        return { x: lx + (g.label.length * 4) + 16, y: ly - GLYPH_SIZE / 2 };
    }
    return { x: geom.top.x - GLYPH_SIZE / 2, y: geom.top.y - 6 - GLYPH_SIZE };
};

export default function GenogramApp() {
    // --- 1. DEFINIZIONE RIFERIMENTI (Tutti in alto, PRIMA di usarli) ---
    const svgRef = useRef<SVGSVGElement>(null);
    const groupRef = useRef<SVGGElement>(null); // <--- Fondamentale per le coordinate
    const containerRef = useRef<HTMLDivElement>(null);
    const cursorRef = useRef({ clientX: 0, clientY: 0 }); // Posizione mouse grezza
    const pennaVistaRef = useRef(0); // ultimo istante in cui la penna era vicina allo schermo
    const isZoomingRef = useRef(false); // <--- NUOVO REF
    const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
    const [stickyNotes, setStickyNotes] = useState<StickyNoteData[]>([]);
    const [structuralMaps, setStructuralMaps] = useState<StructuralMap[]>([]);
    const [showMinuchin, setShowMinuchin] = useState(false);
    const [lifeCycles, setLifeCycles] = useState<LifeCycle[]>([]);
    // null = pannello chiuso; soggetto null = pannello aperto sulla scelta di chi
    const [cicloAperto, setCicloAperto] = useState<{ soggetto: SoggettoCiclo | null } | null>(null);
    // cambia a ogni genogramma: una bozza salvata in ritardo non finisce in quello nuovo
    const cicliGenerazioneRef = useRef(0);
    const [showImageImport, setShowImageImport] = useState(false);
    const [overlayMapId, setOverlayMapId] = useState<string | null>(null);
    // Barra strumenti: sfumatura a destra solo quando il contenuto trabocca davvero
    const toolbarRef = useRef<HTMLDivElement>(null);
    const [toolbarOverflow, setToolbarOverflow] = useState(false);
    const [saveHint, setSaveHint] = useState(false);
    const [showMobileSidebar, setShowMobileSidebar] = useState(false);
    const [showPeopleList, setShowPeopleList] = useState(false);
    // Annunci per screen reader: creazione/selezione/eliminazione sul canvas
    // altrimenti non producono alcun output percepibile.
    const [liveMessage, setLiveMessage] = useState('');
    const [selectedNoteIds, setSelectedNoteIds] = useState<string[]>([]);
    const [showReportConfig, setShowReportConfig] = useState(false);

    // --- GESTIONE TOUCH (PINCH TO ZOOM) ---
    const lastTouchRef = useRef<{ dist: number } | null>(null);

    const handleTouchStart = (e: React.TouchEvent) => {
        // Se ci sono 2 dita, inizia la logica ZOOM e BLOCCA il Pan
        if (e.touches.length === 2) {
            isZoomingRef.current = true; // <--- BLOCCA PAN
            const t1 = e.touches[0];
            const t2 = e.touches[1];
            const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
            lastTouchRef.current = { dist };
        }
    };

    const handleTouchMove = (e: React.TouchEvent) => {
        if (e.touches.length === 2 && lastTouchRef.current) {
            isZoomingRef.current = true; // Assicurati che resti bloccato

            const t1 = e.touches[0];
            const t2 = e.touches[1];
            const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);

            const scaleFactor = dist / lastTouchRef.current.dist;
            const newZoom = Math.min(Math.max(zoom * scaleFactor, 0.1), 5);
            setZoom(newZoom);

            lastTouchRef.current = { dist };
        }
    };

    const handleTouchEnd = (e: React.TouchEvent) => {
        // Se rimaniamo con meno di 2 dita, fine zoom
        if (e.touches.length < 2) {
            lastTouchRef.current = null;
            // Ritardiamo lo sblocco per evitare "salti" finali
            setTimeout(() => { isZoomingRef.current = false; }, 100);
        }
    };

    // --- AUTO FULLSCREEN PER ANDROID/CAPACITOR ---
    // --- FULLSCREEN TOGGLE (manuale, non automatico) ---
    const [isFullscreen, setIsFullscreen] = useState(!!document.fullscreenElement);

    useEffect(() => {
        const onFullscreenChange = () => setIsFullscreen(!!document.fullscreenElement);
        document.addEventListener('fullscreenchange', onFullscreenChange);
        document.addEventListener('webkitfullscreenchange', onFullscreenChange);
        return () => {
            document.removeEventListener('fullscreenchange', onFullscreenChange);
            document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
        };
    }, []);

    const toggleFullscreen = async () => {
        try {
            if (!document.fullscreenElement) {
                if (document.documentElement.requestFullscreen) {
                    await document.documentElement.requestFullscreen();
                } else if ((document.documentElement as any).webkitRequestFullscreen) {
                    await (document.documentElement as any).webkitRequestFullscreen();
                }
            } else {
                if (document.exitFullscreen) {
                    await document.exitFullscreen();
                } else if ((document as any).webkitExitFullscreen) {
                    await (document as any).webkitExitFullscreen();
                }
            }
        } catch (e) {
            console.log("Fullscreen toggle failed:", e);
        }
    };

    useEffect(() => {
        const hideBar = async () => {
            try {
                await StatusBar.hide();
            } catch (e) {
                console.log("Status bar hide not supported on web");
            }
        };
        hideBar();
    }, []);

    // --- FIX S PEN NATIVO (Tramite Capacitor Bridge) ---
    useEffect(() => {
        // Funzione che riceve il segnale da Java
        const handleNativeSPen = (e: any) => {
            // L'evento arriva come CustomEvent dal bridge Capacitor (senza coordinate)
            console.log("S PEN NATIVE:", e);

            // Annulla drag e long-press in corso: senza questo, premere il tasto
            // penna durante un trascinamento lasciava una box-select fantasma
            if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
            if (dragRef.current) dragRef.current = { ...dragRef.current, active: false };
            setDragState(null);

            // Il menu "Aggiungi" esiste solo nell'editor
            if (latestStateRef.current.view !== 'editor') return;

            // Posizione della penna mandata da Java (pixel CSS); se il tasto è
            // arrivato senza posizione, l'ultima nota (aggiornata via pointermove)
            const daJava = typeof e.x === 'number' && typeof e.y === 'number' && Number.isFinite(e.x) && Number.isFinite(e.y);
            const { clientX, clientY } = daJava ? { clientX: e.x, clientY: e.y } : cursorRef.current;
            const { x, y } = getGraphCoordinates(clientX, clientY);

            setContextMenu({ x: clientX, y: clientY, gx: x, gy: y });
        };

        // Ascolta l'evento custom che abbiamo definito in Java "sPenNativeEvent"
        window.addEventListener('sPenNativeEvent', handleNativeSPen);

        return () => {
            window.removeEventListener('sPenNativeEvent', handleNativeSPen);
        };
    }, []);

    // 1. Hook per tracciare il puntatore ovunque nella finestra.
    // pointermove (non mousemove): copre anche penna in hover e touch — la
    // posizione serve al menu S-Pen nativo, che arriva da Java senza coordinate.
    useEffect(() => {
        const handleGlobalMouseMove = (e: PointerEvent) => {
            cursorRef.current = { clientX: e.clientX, clientY: e.clientY };
            if (e.pointerType === 'pen') pennaVistaRef.current = Date.now();
        };
        // Rifiuto del palmo: mentre si usa la penna (anche sospesa sopra lo
        // schermo) i tocchi del dito sul disegno non spostano né zoomano la vista.
        const vicinoPenna = () => Date.now() - pennaVistaRef.current < 700;
        const sulDisegno = (t: EventTarget | null) => !!(t instanceof Element && svgRef.current?.contains(t));
        const pennaGiu = (e: PointerEvent) => {
            if (e.pointerType === 'pen') pennaVistaRef.current = Date.now();
            else if (e.pointerType === 'touch' && vicinoPenna() && sulDisegno(e.target)) { e.stopPropagation(); e.preventDefault(); }
        };
        const ditoGiu = (e: TouchEvent) => {
            const dita = Array.from(e.changedTouches).every(t => (t as Touch & { touchType?: string }).touchType !== 'stylus');
            if (dita && vicinoPenna() && sulDisegno(e.target)) e.stopPropagation();
        };
        window.addEventListener('pointermove', handleGlobalMouseMove);
        window.addEventListener('pointerdown', pennaGiu, true);
        window.addEventListener('touchstart', ditoGiu, true);
        return () => {
            window.removeEventListener('pointermove', handleGlobalMouseMove);
            window.removeEventListener('pointerdown', pennaGiu, true);
            window.removeEventListener('touchstart', ditoGiu, true);
        };
    }, []);

    // 2. Funzione Helper per calcolare la posizione nel grafico
    const getCursorGraphPos = () => {
        const { clientX, clientY } = cursorRef.current;

        // Se il mouse è "invalido" (0,0), usa il centro
        if (clientX === 0 && clientY === 0) return { x: CENTER_POS, y: CENTER_POS };

        if (svgRef.current && groupRef.current) {
            const pt = svgRef.current.createSVGPoint();
            pt.x = clientX;
            pt.y = clientY;
            // Trasformazione magica da schermo a coordinate interne (gestisce zoom/pan)
            const globalPoint = pt.matrixTransform(groupRef.current.getScreenCTM()?.inverse());

            if (snapToGrid) {
                return {
                    x: Math.round(globalPoint.x / SNAP_SIZE) * SNAP_SIZE,
                    y: Math.round(globalPoint.y / SNAP_SIZE) * SNAP_SIZE
                };
            }
            return { x: globalPoint.x, y: globalPoint.y };
        }
        return { x: CENTER_POS, y: CENTER_POS };
    };

    // 3. Funzione per aggiungere la nota (Aggiornata per supportare coordinate custom)
    const addStickyNoteAtCursor = (overrideX?: number, overrideY?: number) => {
        let x, y;

        // Se vengono passate coordinate (dal context menu), usa quelle
        if (overrideX !== undefined && overrideY !== undefined) {
            x = overrideX;
            y = overrideY;
        } else {
            // Altrimenti usa la posizione attuale del cursore/ultimo tocco
            const pos = getCursorGraphPos();
            x = pos.x;
            y = pos.y;
        }

        const newNote: StickyNoteData = {
            id: generateId(),
            x, y,
            width: 160, height: 140,
            text: "Nuova nota...",
            color: NOTE_BG_PALETTES['Classico'][0],
            fontFamily: NOTE_FONTS[0].value,
            opacity: 1.0,
            textColor: NOTE_TEXT_COLORS[0],
            variant: 'classic'
        };

        const newNotesList = [...stickyNotes, newNote];
        setStickyNotes(newNotesList);
        pushState(nodes, edges, groups, newNotesList);
    };

    // Ref per il Drag (lo definiamo qui per pulizia)
    const dragRef = useRef<{
        active: boolean, type: string, sourceId: string,
        startX: number, startY: number, currX: number, currY: number,
        initialNodePositions?: any,
        anchorEnd?: 'from' | 'to', anchorGroupId?: string,
        initialWaypoints?: Record<string, { x: number, y: number }[]>,
        waypointIndex?: number,
        clientStartX?: number, clientStartY?: number,
        initialScrollLeft?: number, initialScrollTop?: number,
        initialPadding?: number,
        pointerId?: number
    } | null>(null);

    // --- 2. HELPER COORDINATE (Ora funziona perché i ref esistono) ---
    // Helper Matematico: Usa la matrice nativa del browser per precisione assoluta
    const getGraphCoordinates = (clientX: number, clientY: number) => {
        if (svgRef.current && groupRef.current) {
            const pt = svgRef.current.createSVGPoint();
            pt.x = clientX;
            pt.y = clientY;
            // Trasforma il punto dallo schermo al sistema di coordinate interno del gruppo
            // (gestisce automaticamente zoom, pan, scroll e posizione finestra)
            return pt.matrixTransform(groupRef.current.getScreenCTM()?.inverse());
        }
        return { x: 0, y: 0 };
    };

    // --- 3. STATI (useState) ---
    const [user, setUser] = useState<any | null>(null);
    const [view, setView] = useState<'dashboard' | 'editor'>('dashboard');
    const [customUser, setCustomUser] = useState(localStorage.getItem('genopro_custom_user') || '');
    const [firebaseConfig, setFirebaseConfig] = useState(localStorage.getItem('genopro_firebase_config') || '');
    const [contextMenu, setContextMenu] = useState<{ x: number, y: number, gx: number, gy: number } | null>(null);
    const [showHelp, setShowHelp] = useState(false);


    // --- 2. STATO SINCRONIZZAZIONE ---
    const [syncStatus, setSyncStatus] = useState<'synced' | 'syncing' | 'error' | 'offline'>('offline');
    const isRemoteUpdate = useRef(false);

    // --- 3. DATI DASHBOARD (Quelli che mancavano) ---
    const [genograms, setGenograms] = useState<GenogramMeta[]>([]);
    const [categories, setCategories] = useState<CategoryDef[]>(() => {
        const saved = localStorage.getItem('genopro_categories');
        return saved ? JSON.parse(saved) : DEFAULT_CATEGORIES;
    });
    // categorie create da chi usa l'app: si creano, modificano, eliminano;
    // viaggiano dentro i genogrammi (categoryDef), così su un altro dispositivo
    // ricompaiono da sole. Quelle eliminate non tornano.
    const [categorieTolte, setCategorieTolte] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('genopro_categorie_tolte') || '[]'); } catch { return []; } });
    useEffect(() => { localStorage.setItem('genopro_categorie_tolte', JSON.stringify(categorieTolte)); }, [categorieTolte]);
    const [modaleCategoria, setModaleCategoria] = useState<{ cat: CategoryDef | null, assegna?: boolean } | null>(null);
    const [filterCategory, setFilterCategory] = useState<string>('ALL');
    const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'name_asc'>('date_desc');
    const [searchTerm, setSearchTerm] = useState("");
    const [showCategoryMenu, setShowCategoryMenu] = useState(false);

    // --- 4. INIZIALIZZAZIONE FIREBASE (Robusta) ---
    const { auth, db } = useMemo(() => {
        try {
            let conf = null;
            if (firebaseConfig) {
                conf = parseFirebaseConfig(firebaseConfig);
            }
            else if (typeof (window as any).__firebase_config !== 'undefined') {
                conf = JSON.parse((window as any).__firebase_config);
            }

            if (!conf || !conf.apiKey) return { auth: null, db: null };

            const app = !getApps().length ? initializeApp(conf) : getApp();
            return { auth: getAuth(app), db: getFirestore(app) };
        } catch (e) {
            console.error("Firebase Init Error:", e);
            return { auth: null, db: null };
        }
    }, [firebaseConfig]);

    // --- 5. LOGICA FILTRI DASHBOARD ---
    const filteredGenograms = useMemo(() => {
        return genograms.filter(g => {
            const matchesSearch = g.title.toLowerCase().includes(searchTerm.toLowerCase());
            const matchesCat = filterCategory === 'ALL' || (g.category === filterCategory) || (filterCategory === 'other' && !categories.some(c => c.id === g.category));
            return matchesSearch && matchesCat;
        }).sort((a, b) => {
            if (sortBy === 'date_desc') return b.lastModified - a.lastModified;
            if (sortBy === 'date_asc') return a.lastModified - b.lastModified;
            if (sortBy === 'name_asc') return a.title.localeCompare(b.title);
            return 0;
        });
    }, [genograms, filterCategory, sortBy, searchTerm, categories]);

    // Persistenza impostazioni locali
    useEffect(() => { localStorage.setItem('genopro_categories', JSON.stringify(categories)); }, [categories]);
    useEffect(() => {
        const nuove = genograms.map(g => (g as any).categoryDef as CategoryDef | undefined)
            .filter((c): c is CategoryDef => !!c && !!c.id && !categories.some(x => x.id === c.id) && !categorieTolte.includes(c.id));
        if (nuove.length) setCategories(prev => nuove.reduce((l, c) => l.some(x => x.id === c.id) ? l : withCategory(l, { ...c, custom: true }), prev));
    }, [genograms]);
    useEffect(() => { localStorage.setItem('genopro_custom_user', customUser); }, [customUser]);
    useEffect(() => { localStorage.setItem('genopro_firebase_config', firebaseConfig); }, [firebaseConfig]);


    const appId = typeof (window as any).__app_id !== 'undefined' ? (window as any).__app_id : 'default-app-id';

    const [currentGenId, setCurrentGenId] = useState<string | null>(null);
    const [metaTitle, setMetaTitle] = useState("Nuovo Genogramma");
    const [metaCategory, setMetaCategory] = useState("family");

    const [nodes, setNodes] = useState<GenNode[]>([]);
    const [edges, setEdges] = useState<RelationEdge[]>([]);
    const [groups, setGroups] = useState<NodeGroup[]>([]);
    const [customPresets, setCustomPresets] = useState<CustomPreset[]>([]);

    const {
        history, historyIndex, pushState, updateNodes, updateEdges, updateGroups,
        updateAllWithNotes, updateAll, handleUndo, handleRedo, resetHistory
    } = useGenogramHistory({ nodes, setNodes, edges, setEdges, groups, setGroups, stickyNotes, setStickyNotes });

    useEffect(() => {
        if (history.length === 0 && view === 'editor') {
            pushState(nodes, edges, groups, stickyNotes);
        }
    }, [view]);

    const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
    const [selectedEdgeIds, setSelectedEdgeIds] = useState<string[]>([]);
    const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);

    // STATI CON PERSISTENZA LOCAL STORAGE
    // --- GESTIONE TEMI (AGGIORNATA) ---
    const [themeId, setThemeId] = useState<string>(() => localStorage.getItem('genopro_theme_id') || 'light');
    const currentTheme = useMemo(() => PRESET_THEMES.find(t => t.id === themeId) || PRESET_THEMES[0], [themeId]);

    // Manteniamo 'darkMode' derivato per non rompere la logica esistente dei nodi
    const darkMode = currentTheme.type === 'dark';

    useEffect(() => { localStorage.setItem('genopro_theme_id', themeId); }, [themeId]);

    const [snapToGrid, setSnapToGrid] = useState(() => localStorage.getItem('genopro_snap') !== 'false');
    const [showLabels, setShowLabels] = useState<'age' | 'year' | 'date' | 'none'>(() => (localStorage.getItem('genopro_labels') as any) || 'age');
    // Popover "Valutazioni circonflesse": elenco dei gruppi di Olson, anche quelli nascosti dal disegno
    const [showCircPanel, setShowCircPanel] = useState(false);
    const circPanelRef = useRef<HTMLDivElement>(null);
    const circBtnRef = useRef<HTMLButtonElement>(null);
    const [showLegend, setShowLegend] = useState(() => localStorage.getItem('genopro_legend') === 'true');

    // Effetti per salvare le preferenze
    useEffect(() => { localStorage.setItem('genopro_snap', String(snapToGrid)); }, [snapToGrid]);
    useEffect(() => { localStorage.setItem('genopro_labels', showLabels); }, [showLabels]);
    useEffect(() => { localStorage.setItem('genopro_legend', String(showLegend)); }, [showLegend]);

    const [showSettings, setShowSettings] = useState(false);
    const [showReport, setShowReport] = useState(false);
    const [selectionMode, setSelectionMode] = useState(false);
    const [showDesigner, setShowDesigner] = useState(false);
    const [isPanMode, setIsPanMode] = useState(false);

    const [dragState, setDragState] = useState<any>(null);
    const [quickMenu, setQuickMenu] = useState<{ x: number, y: number, edgeId: string, mode: 'child' | 'spouse' | 'link' | 'parents' } | null>(null);
    const [zoom, setZoom] = useState(1);
    const [exportScale, setExportScale] = useState(4);
    // "Nomi anonimi": vale per tutti i file esportati, mai per il canvas né per i dati salvati
    const [exportAnonimo, setExportAnonimo] = useState<boolean>(leggiAnonimo);
    const impostaAnonimo = (v: boolean) => {
        setExportAnonimo(v);
        try { localStorage.setItem(CHIAVE_ANONIMO, String(v)); } catch { /* storage non disponibile: la scelta vale per la sessione */ }
    };

    // --- GESTIONE TASTO INDIETRO (Hardware / Browser) ---
    const latestStateRef = useRef({
        view, showSettings, showReport, showReportConfig, showDesigner, showHelp,
        showCategoryMenu, editingGroupId, selectedNodeIds, selectedEdgeIds, selectedGroupIds, selectedNoteIds, cicloAperto
    });
    useEffect(() => {
        latestStateRef.current = {
            view, showSettings, showReport, showReportConfig, showDesigner, showHelp,
            showCategoryMenu, editingGroupId, selectedNodeIds, selectedEdgeIds, selectedGroupIds, selectedNoteIds, cicloAperto
        };
    });

    const goBack = useCallback(async () => {
        const state = latestStateRef.current;
        let handled = false;

        if (state.showSettings) { setShowSettings(false); handled = true; }
        else if (state.showReport) { setShowReport(false); handled = true; }
        else if (state.showReportConfig) { setShowReportConfig(false); handled = true; }
        else if (state.showDesigner) { setShowDesigner(false); handled = true; }
        else if (state.showHelp) { setShowHelp(false); handled = true; }
        else if (state.showCategoryMenu) { setShowCategoryMenu(false); handled = true; }
        else if (state.cicloAperto && state.view === 'editor') { setCicloAperto(null); handled = true; }
        else if (state.editingGroupId !== null) { setEditingGroupId(null); handled = true; }
        else if (state.selectedNodeIds.length > 0) { setSelectedNodeIds([]); handled = true; }
        else if (state.selectedEdgeIds.length > 0) { setSelectedEdgeIds([]); handled = true; }
        else if (state.selectedGroupIds.length > 0) { setSelectedGroupIds([]); handled = true; }
        else if (state.selectedNoteIds.length > 0) { setSelectedNoteIds([]); handled = true; }
        else if (state.view === 'editor') { setView('dashboard'); handled = true; }

        return handled;
    }, []);

    useEffect(() => {
        let capHandle: any = null;

        const initBackListener = async () => {
            // Capacitor Listener per Android
            try {
                capHandle = await CapacitorApp.addListener('backButton', async () => {
                    const handled = await goBack();
                    // Dalla schermata iniziale l'app va in secondo piano (come le
                    // app di sistema) invece di chiudersi: riaprendola si ritrova tutto
                    if (!handled) {
                        CapacitorApp.minimizeApp().catch(() => CapacitorApp.exitApp());
                    }
                });
            } catch (err) {
                console.log("Capacitor backButton non supportato", err);
            }
        };
        initBackListener();

        // Listener per Web Browser
        const handlePopState = async () => {
            const handled = await goBack();
            if (handled) {
                // Ripristiniamo la history in modo da poter intercettare nuovamente il back
                window.history.pushState(null, '', window.location.href);
            }
        };
        window.history.pushState(null, '', window.location.href);
        window.addEventListener('popstate', handlePopState);

        return () => {
            if (capHandle) capHandle.remove();
            window.removeEventListener('popstate', handlePopState);
        };
    }, [goBack]);


    // 2. AUTOSAVE INTELLIGENTE (localStorage + Firebase) — vedi hooks/useAutosave
    useAutosave({ categoryDef: categories.find(c => c.id === metaCategory && c.custom), view, currentGenId, metaTitle, metaCategory, nodes, edges, groups, stickyNotes, structuralMaps, lifeCycles, customPresets, historyIndex, isRemoteUpdate, user, db, appId, customUser, setSyncStatus });

    useEffect(() => {
        const el = toolbarRef.current;
        if (!el) { setToolbarOverflow(false); return; }
        const check = () => setToolbarOverflow(el.scrollWidth > el.clientWidth + 4);
        check();
        window.addEventListener('resize', check);
        return () => window.removeEventListener('resize', check);
    }, [view]);

    // Escape chiude le modali aperte: nessuna lo supportava (si poteva uscire
    // solo cliccando la X o l'overlay), bloccante per chi usa solo la tastiera.
    useEffect(() => {
        const onEsc = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            if (showImageImport) return setShowImageImport(false);
            if (showMinuchin) return setShowMinuchin(false);      // gestisce da sé i sotto-livelli
            if (showReportConfig) return setShowReportConfig(false);
            if (showReport) return setShowReport(false);
            if (showDesigner) return setShowDesigner(false);
            if (showSettings) return setShowSettings(false);
            if (showHelp) return setShowHelp(false);
            // fuori dal pannello del ciclo di vita Esc prima deseleziona, poi lo chiude
            if (cicloAperto && !selectedNodeIds.length && !selectedEdgeIds.length && !selectedGroupIds.length && !selectedNoteIds.length) setCicloAperto(null);
        };
        window.addEventListener('keydown', onEsc);
        return () => window.removeEventListener('keydown', onEsc);
    }, [showImageImport, showMinuchin, showReportConfig, showReport, showDesigner, showSettings, showHelp, cicloAperto, selectedNodeIds, selectedEdgeIds, selectedGroupIds, selectedNoteIds]);

    // Shortcut "i" per legenda
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'i' && !['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) {
                setShowLegend(prev => !prev);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    // Pinch-to-zoom / Ctrl+rotella globale — vedi hooks/useZoomPan
    usePinchZoom(setZoom);

    const nodesRef = useRef(nodes);
    useEffect(() => { nodesRef.current = nodes; }, [nodes]);
    const edgesRef = useRef(edges);
    useEffect(() => { edgesRef.current = edges; }, [edges]);
    const selectedNodeIdsRef = useRef(selectedNodeIds);
    useEffect(() => { selectedNodeIdsRef.current = selectedNodeIds; }, [selectedNodeIds]);
    const groupsRef = useRef(groups);
    useEffect(() => { groupsRef.current = groups; }, [groups]);
    const stickyNotesRef = useRef(stickyNotes);
    useEffect(() => { stickyNotesRef.current = stickyNotes; }, [stickyNotes]);
    // --- ALIGNMENT TOOLS (Aggiornato: Raggio Custom e Rotazione) ---
    const alignNodes = (type: 'h' | 'v' | 'circle' | 'grid' | 'diagonal') => {
        if (selectedNodeIds.length === 0) return;

        const selected = nodes.filter(n => selectedNodeIds.includes(n.id));

        // 1. Calcola il Centroide
        const avgX = selected.reduce((acc, n) => acc + n.x, 0) / selected.length;
        const avgY = selected.reduce((acc, n) => acc + n.y, 0) / selected.length;

        // 2. Ordinamento "Visivo"
        const sortedSelection = [...selected];

        if (type === 'circle') {
            // Ordina in senso orario
            sortedSelection.sort((a, b) => {
                const angA = Math.atan2(a.y - avgY, a.x - avgX);
                const angB = Math.atan2(b.y - avgY, b.x - avgX);
                return angA - angB;
            });
        } else if (type === 'h') {
            sortedSelection.sort((a, b) => a.x - b.x);
        } else if (type === 'v') {
            sortedSelection.sort((a, b) => a.y - b.y);
        } else if (type === 'diagonal') {
            sortedSelection.sort((a, b) => (a.x + a.y) - (b.x + b.y));
        } else if (type === 'grid') {
            sortedSelection.sort((a, b) => {
                if (Math.abs(a.y - b.y) > 40) return a.y - b.y;
                return a.x - b.x;
            });
        }

        // 3. Calcolo Raggio (Con Prompt Utente)
        let radius = 150;
        if (type === 'circle') {
            const currentAvgRadius = selected.reduce((acc, n) => acc + Math.hypot(n.x - avgX, n.y - avgY), 0) / selected.length;
            const userRadius = prompt("Inserisci raggio cerchio (px):", Math.round(currentAvgRadius).toString());
            if (userRadius !== null) radius = parseInt(userRadius) || 150;
            else return; // Annulla se utente preme Esc
        }

        updateNodes(prev => prev.map((n) => {
            if (!selectedNodeIds.includes(n.id)) return n;

            const idx = sortedSelection.findIndex(s => s.id === n.id);

            if (type === 'h') return { ...n, y: Math.round(avgY / SNAP_SIZE) * SNAP_SIZE };
            if (type === 'v') return { ...n, x: Math.round(avgX / SNAP_SIZE) * SNAP_SIZE };

            // Disposizione a Cerchio (FIX ROTAZIONE)
            if (type === 'circle') {
                if (selected.length < 2) return n;
                const step = (2 * Math.PI) / selected.length;

                // FIX: Invece di forzare -PI/2 (ore 12), prendiamo l'angolo del PRIMO nodo ordinato
                // Questo mantiene la rotazione relativa del gruppo che hai disegnato
                const firstNode = sortedSelection[0];
                const currentStartAngle = Math.atan2(firstNode.y - avgY, firstNode.x - avgX);

                const angle = currentStartAngle + (step * idx);

                return {
                    ...n,
                    x: Math.round((avgX + radius * Math.cos(angle)) / SNAP_SIZE) * SNAP_SIZE,
                    y: Math.round((avgY + radius * Math.sin(angle)) / SNAP_SIZE) * SNAP_SIZE
                };
            }

            if (type === 'grid') {
                const cols = Math.ceil(Math.sqrt(selected.length));
                const row = Math.floor(idx / cols);
                const col = idx % cols;
                const gridW = (cols - 1) * 120;
                const gridH = (Math.ceil(selected.length / cols) - 1) * 120;
                const startX = avgX - gridW / 2;
                const startY = avgY - gridH / 2;
                return { ...n, x: Math.round((startX + col * 120) / SNAP_SIZE) * SNAP_SIZE, y: Math.round((startY + row * 120) / SNAP_SIZE) * SNAP_SIZE };
            }

            if (type === 'diagonal') {
                const offset = (idx - (selected.length - 1) / 2) * 80;
                return { ...n, x: Math.round((avgX + offset) / SNAP_SIZE) * SNAP_SIZE, y: Math.round((avgY + offset) / SNAP_SIZE) * SNAP_SIZE };
            }
            return n;
        }));
    };

    // --- BILANCIAMENTO SEMI-AUTOMATICO (GENITORI <-> FIGLI) ---
    const balanceGenerations = (mode: 'align-children' | 'align-parents') => {
        const selected = nodes.filter(n => selectedNodeIds.includes(n.id));
        if (selected.length < 2) return;

        const sortedByY = [...selected].sort((a, b) => a.y - b.y);
        const rows: GenNode[][] = [];

        let currentRow: GenNode[] = [sortedByY[0]];
        for (let i = 1; i < sortedByY.length; i++) {
            const curr = sortedByY[i];
            const prev = sortedByY[i - 1];
            if (Math.abs(curr.y - prev.y) < 50) {
                currentRow.push(curr);
            } else {
                rows.push(currentRow);
                currentRow = [curr];
            }
        }
        rows.push(currentRow);

        if (rows.length < 2) return alert("Seleziona persone di almeno due generazioni diverse");

        const topRow = rows[0];
        const bottomRow = rows[rows.length - 1];

        topRow.sort((a, b) => a.x - b.x);
        bottomRow.sort((a, b) => a.x - b.x);

        const GAP = 40;
        const NODE_FULL_W = NODE_WIDTH + GAP;

        updateNodes(prev => prev.map(n => {
            if (!selectedNodeIds.includes(n.id)) return n;

            if (mode === 'align-children') {
                if (bottomRow.some(bn => bn.id === n.id)) {
                    const parentsMin = topRow[0].x;
                    const parentsMax = topRow[topRow.length - 1].x + NODE_WIDTH;
                    const parentsCenter = (parentsMin + parentsMax) / 2;
                    const childrenTotalWidth = (bottomRow.length * NODE_WIDTH) + ((bottomRow.length - 1) * GAP);
                    const startX = parentsCenter - (childrenTotalWidth / 2);
                    const idx = bottomRow.findIndex(bn => bn.id === n.id);
                    return { ...n, x: startX + (idx * NODE_FULL_W), y: topRow[0].y + 180 }; // Allinea anche Y
                }
            }

            if (mode === 'align-parents') {
                if (topRow.some(pn => pn.id === n.id)) {
                    const childrenMin = bottomRow[0].x;
                    const childrenMax = bottomRow[bottomRow.length - 1].x + NODE_WIDTH;
                    const childrenCenter = (childrenMin + childrenMax) / 2;
                    const parentsTotalWidth = (topRow.length * NODE_WIDTH) + ((topRow.length - 1) * GAP);
                    const startX = childrenCenter - (parentsTotalWidth / 2);
                    const idx = topRow.findIndex(pn => pn.id === n.id);
                    return { ...n, x: startX + (idx * NODE_FULL_W) };
                }
            }
            return n;
        }));
    };


    // --- AUTH & INIT ---
    useEffect(() => {
        if (!auth) return;
        const ia = async () => {
            // 1. Tenta login con token custom (se fornito dall'ambiente)
            const t = (window as any).__initial_auth_token;
            if (t) {
                await signInWithCustomToken(auth, t).catch(e => console.error("Token Auth Error:", e));
            } else {
                // 2. Fallback su login anonimo
                await signInAnonymously(auth).catch(e => console.error("Anon Auth Error:", e));
            }
        };
        ia();
        return onAuthStateChanged(auth, (u) => {
            setUser(u);
            // Se non c'è un customUser impostato, usa l'UID di Firebase come default per evitare percorsi vuoti
            if (!customUser && u) {
                // Opzionale: decommenta se vuoi forzare l'UID come default visibile
                // setCustomUser(u.uid); 
            }
        });
    }, [auth]);
    // Caricamento Lista Genogrammi (Ibrido)
    useEffect(() => {
        // 1. Carica sempre indice locale arricchito con i draft completi
        const enrichedLocalList = readLocalIndex().map(readFullGenogram);

        // Se offline, mostra solo locali
        if (!user || !db) {
            setGenograms(enrichedLocalList);
            return;
        }

        const pathPart = customUser ? customUser : user.uid;
        if (!pathPart) { setGenograms(enrichedLocalList); return; }

        try {
            const q = query(collection(db, 'artifacts', appId, 'users', pathPart, 'genograms'));
            const u = onSnapshot(q, (s) => {
                const remoteList: GenogramMeta[] = [];
                s.forEach(d => remoteList.push({ id: d.id, ...d.data() } as GenogramMeta));

                // MERGE LISTE: Priorità al record PIU' RECENTE (locale o online)
                const mergedMap = new Map();
                enrichedLocalList.forEach(g => mergedMap.set(g.id, g));

                remoteList.forEach(g => {
                    const local = mergedMap.get(g.id);
                    if (!local || g.lastModified >= local.lastModified) {
                        mergedMap.set(g.id, g);
                        // Inoltre, se online è più recente, aggiorniamo il draft locale per performance future!
                        localStorage.setItem(`genopro_data_${g.id}`, JSON.stringify(g));
                    }
                });

                setGenograms(Array.from(mergedMap.values()));
            }, () => {
                console.error("Dashboard offline, uso cache locale");
                setGenograms(enrichedLocalList);
            });
            return () => u();
        } catch (e) {
            setGenograms(enrichedLocalList);
        }
    }, [user, db, customUser]);
    // senza Firebase l'elenco non si aggiorna da solo: si rilegge tornando alla dashboard
    useEffect(() => { if (view === 'dashboard' && (!user || !db)) setGenograms(readLocalIndex().map(readFullGenogram)); }, [view]);

    // Aprendo un genogramma si inquadra il DISEGNO, non il centro del foglio:
    // un genogramma che sta altrove, o più grande dello schermo (sul telefono
    // quasi sempre), si apriva mostrandone un pezzo o niente. Mai oltre il
    // 100%, e non sotto il 40%, dove i nomi diventano illeggibili.
    useLayoutEffect(() => {
        if (view !== 'editor') return;
        const t = setTimeout(() => {
            const c = containerRef.current;
            if (!c) return;
            if (nodesRef.current.length === 0 && stickyNotesRef.current.length === 0) {
                c.scrollTo(CENTER_POS - c.clientWidth / 2, CENTER_POS - c.clientHeight / 2);
            } else inquadra({ maxZoom: 1, minZoom: 0.4, smooth: false });
        }, 100);
        return () => clearTimeout(t);
    }, [view]);
    const handleSave = () => {
        // Niente alert() su dati clinici: il salvataggio e' gia' automatico, lo
        // confermiamo con un messaggio effimero accanto all'indicatore di sync.
        setSaveHint(true);
        setTimeout(() => setSaveHint(false), 2200);
    };
    // --- 1. GESTIONE STATO CORRETTA (FIX PER DATI FANTASMA) ---

    // Funzione helper per resettare pulito lo stato e la storia
    const resetEditorState = (newNodes: GenNode[], newEdges: RelationEdge[], newGroups: NodeGroup[], newNotes: StickyNoteData[] = [], newMaps: StructuralMap[] = [], newCycles: LifeCycle[] = []) => {
        setNodes(newNodes);
        setEdges(newEdges);
        setGroups(newGroups);
        setStickyNotes(newNotes); // <--- NUOVO
        setStructuralMaps(newMaps);
        cicliGenerazioneRef.current++;
        setLifeCycles(newCycles);
        setCicloAperto(null);

        resetHistory({ nodes: newNodes, edges: newEdges, groups: newGroups, stickyNotes: newNotes });
    };

    const handleNewGenogram = () => {
        setCurrentGenId(generateId());
        setMetaTitle("Nuovo Genogramma");
        setMetaCategory('family');
        // Resetta tutto usando l'helper sicuro
        resetEditorState([], [], []);
        setView('editor');
    };
    // --- CARTIGLIO: area di parcheggio per persone create dalle mappe Minuchin ---
    // Una persona è "in attesa" solo se creata da una mappa (segno inAttesa): il
    // segno si toglie quando la si trascina nel genogramma. Il parcheggio sta a
    // sinistra del genogramma, ovunque sia. (Prima si riconosceva dalla posizione
    // in un riquadro fisso della tela, e la cornice compariva anche attorno a
    // persone vere che si trovavano lì.)
    const STAGING = { cols: 3, dx: 110, dy: 120 };
    // Più persone in un solo passo (e un solo "Annulla"): updateNodes risolve gli
    // updater sui nodi dell'ultimo disegno, quindi due chiamate di fila perderebbero la prima.
    const addPeopleToStaging = (people: { name: string, gender: Gender }[]): string[] => {
        if (!people.length) return [];
        const tutti = nodesRef.current;
        const inAttesa = tutti.filter(n => n.inAttesa);
        const veri = tutti.filter(n => !n.inAttesa);
        const origine = inAttesa.length
            ? { x: Math.min(...inAttesa.map(n => n.x)), y: Math.min(...inAttesa.map(n => n.y)) }
            : veri.length
                ? { x: Math.min(...veri.map(n => n.x)) - STAGING.cols * STAGING.dx - 160, y: Math.min(...veri.map(n => n.y)) }
                : { x: CENTER_POS - 400, y: CENTER_POS - 200 };
        const nuovi: GenNode[] = people.map(({ name, gender }, k) => {
            const i = inAttesa.length + k;
            return { id: generateId(), x: origine.x + (i % STAGING.cols) * STAGING.dx, y: origine.y + Math.floor(i / STAGING.cols) * STAGING.dy, gender, name, birthDate: '', deceased: false, indexPerson: false, substanceAbuse: false, mentalIssue: false, physicalIssue: false, recovery: false, gayLesbian: false, notes: [], inAttesa: true };
        });
        // il ref si aggiorna subito: l'effetto arriva solo dopo il disegno
        nodesRef.current = [...tutti, ...nuovi];
        updateNodes(nodesRef.current);
        return nuovi.map(n => n.id);
    };
    const addPersonFromMap = (name: string, gender: Gender): string => addPeopleToStaging([{ name, gender }])[0];

    // --- CICLO DI VITA ---
    const generazioneCicli = cicliGenerazioneRef.current;
    const cambiaCicli: React.Dispatch<React.SetStateAction<LifeCycle[]>> = u => { if (generazioneCicli === cicliGenerazioneRef.current) setLifeCycles(u); };
    const creaCitate = (names: string[]): string[] => {
        if (generazioneCicli !== cicliGenerazioneRef.current) return [];
        const ids = addPeopleToStaging(names.map(name => ({ name, gender: 'Unknown' as Gender })));
        setLiveMessage(`Aggiunte al genogramma, da sistemare: ${names.join(', ')}`);
        return ids;
    };
    const apriCiclo = (soggetto: SoggettoCiclo | null) => { setShowPeopleList(false); setCicloAperto({ soggetto }); };
    const apriCicloDallaBarra = () => {
        const g = groups.find(x => x.id === selectedGroupIds[0]);
        apriCiclo(g ? { memberIds: g.memberIds, groupId: g.id } : selectedNodeIds.length ? { memberIds: selectedNodeIds } : null);
    };
    const mostraDalCiclo = (id: string) => {
        // sul telefono il pannello copre tutto: si chiude per far vedere la persona
        const aTuttoSchermo = window.innerWidth < 640;
        if (aTuttoSchermo) setCicloAperto(null);
        // il pannello copre la destra del canvas: si centra nella parte che resta visibile
        selectPersonFromList(id, { coperto: aTuttoSchermo ? 0 : Math.min(640, containerRef.current?.clientWidth || 0) });
    };
    const bottoneCiclo = (s: SoggettoCiclo) => {
        const n = trovaCiclo(lifeCycles, s)?.events.length || 0;
        return (
            <button onClick={() => apriCiclo(s)} className="w-full min-h-[2.5rem] rounded-lg border-2 text-xs font-bold flex items-center justify-center gap-2 theme-hover"
                style={{ borderColor: 'var(--theme-accent)', color: 'var(--theme-accent)' }}>
                <ListOrdered size={16} /> Ciclo di vita
                {n > 0 && <span className="px-1.5 rounded-full text-[10px] leading-4" style={{ background: 'var(--theme-accent)', color: 'var(--theme-bg-panel)' }} aria-label={n === 1 ? '1 evento' : `${n} eventi`}>{n}</span>}
            </button>
        );
    };

    // --- IMPORT DA IMMAGINE ---
    // Arrivano posizioni relative al centro del disegno: si traslano al centro
    // del canvas. Persone e relazioni entrano con un solo updateAll, non con
    // due chiamate separate: un'importazione è un gesto unico e l'annulla deve
    // disfarla tutta, non una persona per volta.
    // I tipi di relazione sono quelli neutri ('matrimonio', 'figlio
    // biologico'): dall'immagine si legge CHI è legato a chi, non come.
    const importFromImage = (people: ImportedPerson[], links: ImportedLink[]) => {
        if (people.length === 0) return;
        const ids = people.map(() => generateId());
        const newNodes: GenNode[] = people.map((p, i) => ({
            id: ids[i], x: snap(CENTER_POS + p.x), y: snap(CENTER_POS + p.y),
            gender: p.gender, name: p.name, birthDate: p.birthDate,
            deceased: p.deceased, indexPerson: false,
            substanceAbuse: false, mentalIssue: false, physicalIssue: false, recovery: false,
            gayLesbian: false, notes: [],
        }));
        const newEdges: RelationEdge[] = links
            .filter(l => ids[l.a] && ids[l.b])
            .map(l => ({
                id: generateId(), fromId: ids[l.a], toId: ids[l.b],
                type: l.kind === 'child' ? 'child-bio' : 'marriage',
                label: '', notes: [],
            }));
        updateAll(
            [...nodesRef.current, ...newNodes],
            [...edgesRef.current, ...newEdges],
            groupsRef.current,
        );
        setSelectedNodeIds(ids);
        setShowImageImport(false);
        setLiveMessage(`Importate ${newNodes.length} persone e ${newEdges.length} relazioni dall'immagine`);
    };

    const addNodeAtCenter = (gender: Gender) => {
        setLiveMessage(`Aggiunta persona ${gender === 'M' ? 'maschio' : gender === 'F' ? 'femmina' : ''} al centro del canvas`); const n = { id: generateId(), x: CENTER_POS, y: CENTER_POS, gender, name: 'Nuovo', birthDate: '', deceased: false, indexPerson: false, substanceAbuse: false, mentalIssue: false, physicalIssue: false, recovery: false, gayLesbian: false, notes: [] }; updateNodes(prev => [...prev, n]); setSelectedNodeIds([n.id]); };

    // Persona creata da tastiera (M/F, S/C/P): il suo nome si scrive subito
    const [daNominare, setDaNominare] = useState<string | null>(null);
    const nominaDopoRef = useRef(false);
    // vale solo per la creazione appena chiesta: se non nasce nessuno, si dimentica
    const nominaProssima = () => { nominaDopoRef.current = true; setTimeout(() => { nominaDopoRef.current = false; }, 400); };
    useEffect(() => {
        if (!nominaDopoRef.current || !selectedNodeIds.length) return;
        nominaDopoRef.current = false;
        setDaNominare(selectedNodeIds[0]);
    }, [selectedNodeIds]);

    const addNodeAtPos = (gender: Gender, x: number, y: number) => {
        // Snap to grid se attivo
        if (snapToGrid) {
            x = Math.round(x / SNAP_SIZE) * SNAP_SIZE;
            y = Math.round(y / SNAP_SIZE) * SNAP_SIZE;
        }
        const n = { id: generateId(), x, y, gender, name: 'Nuovo', birthDate: '', deceased: false, indexPerson: false, substanceAbuse: false, mentalIssue: false, physicalIssue: false, recovery: false, gayLesbian: false, notes: [] };
        updateNodes(prev => [...prev, n]);
        setSelectedNodeIds([n.id]);
    };

    const createGroup = () => { if (selectedNodeIds.length === 0) return alert("Seleziona nodi"); const g = { id: generateId(), memberIds: [...selectedNodeIds], type: 'household', label: 'Nuovo Gruppo', color: '#000000', notes: [] } as NodeGroup; updateGroups(prev => [...prev, g]); setSelectedGroupIds([g.id]); setSelectedNodeIds([]); };

    // --- HELPERS AGGIUNTA RAPIDA ---
    // Helper per arrotondare alla griglia quando snap è attivo
    const snap = (v: number) => snapToGrid ? Math.round(v / SNAP_SIZE) * SNAP_SIZE : v;

    // Selezione dall'elenco: seleziona, annuncia e centra la persona nel canvas
    const selectPersonFromList = (id: string, opts?: { additive?: boolean, coperto?: number }) => {
        const n = nodesRef.current.find(x => x.id === id);
        setSelectedNodeIds(prev => opts?.additive ? (prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id]) : [id]);
        setSelectedEdgeIds([]); setSelectedGroupIds([]); setSelectedNoteIds([]);
        if (n) {
            setLiveMessage(`Selezionata ${describePerson(n, edgesRef.current)}`);
            const c = containerRef.current;
            if (c) {
                const cx = CENTER_POS + (n.x + NODE_WIDTH / 2 - CENTER_POS) * zoom;
                const cy = CENTER_POS + (n.y + NODE_HEIGHT / 2 - CENTER_POS) * zoom;
                const visibile = Math.max(0, c.clientWidth - (opts?.coperto || 0));
                c.scrollTo({ left: cx - visibile / 2, top: cy - c.clientHeight / 2, behavior: 'smooth' });
            }
        }
    };

    // Duplica i nodi selezionati (Ctrl+D), incluse le relazioni interne alla selezione
    const duplicateSelectedNodes = () => {
        if (selectedNodeIds.length === 0) return;
        const idMap = new Map<string, string>();
        const clones = nodesRef.current.filter(n => selectedNodeIds.includes(n.id)).map(n => {
            const newId = generateId();
            idMap.set(n.id, newId);
            // indexPerson resta unico: la copia non deve creare un secondo paziente indice
            return { ...n, id: newId, x: snap(n.x + 40), y: snap(n.y + 40), indexPerson: false };
        });
        const cloneEdges = edgesRef.current
            .filter(e => idMap.has(e.fromId) && idMap.has(e.toId))
            .map(e => ({ ...e, id: generateId(), fromId: idMap.get(e.fromId)!, toId: idMap.get(e.toId)! }));
        updateAll([...nodesRef.current, ...clones], [...edgesRef.current, ...cloneEdges], groupsRef.current);
        setSelectedNodeIds(clones.map(c => c.id));
        setSelectedEdgeIds([]);
    };

    const addParentsToSelection = () => {
        if (selectedNodeIds.length !== 1) return alert("Seleziona una persona");
        const srcId = selectedNodeIds[0];
        const srcNode = nodes.find(n => n.id === srcId);
        if (!srcNode) return;
        const fId = generateId(); const mId = generateId();
        const parentY = snap(srcNode.y - 150);
        const f = { id: fId, x: snap(srcNode.x - 80), y: parentY, gender: 'M', name: 'Padre', birthDate: '', deceased: false, indexPerson: false, substanceAbuse: false, mentalIssue: false, physicalIssue: false, recovery: false, gayLesbian: false, notes: [] };
        const m = { id: mId, x: snap(srcNode.x + 80), y: parentY, gender: 'F', name: 'Madre', birthDate: '', deceased: false, indexPerson: false, substanceAbuse: false, mentalIssue: false, physicalIssue: false, recovery: false, gayLesbian: false, notes: [] };
        const newEs = [{ id: generateId(), fromId: fId, toId: mId, type: 'marriage', label: '', notes: [] }, { id: generateId(), fromId: fId, toId: srcId, type: 'child-bio', label: '', notes: [] }, { id: generateId(), fromId: mId, toId: srcId, type: 'child-bio', label: '', notes: [] }];
        updateAll([...nodes, f as GenNode, m as GenNode], [...edges, ...newEs], groups);
        setSelectedNodeIds([fId, mId]);
    };
    const addSpouseToSelection = () => {
        if (selectedNodeIds.length !== 1) return alert("Seleziona una persona");
        const srcId = selectedNodeIds[0];
        const srcNode = nodes.find(n => n.id === srcId);
        if (!srcNode) return;
        const nId = generateId();
        const newN = { id: nId, x: snap(srcNode.x + 120), y: snap(srcNode.y), gender: srcNode.gender === 'M' ? 'F' : 'M', name: 'Partner', birthDate: '', deceased: false, indexPerson: false, substanceAbuse: false, mentalIssue: false, physicalIssue: false, recovery: false, gayLesbian: false, notes: [] };
        const newE = { id: generateId(), fromId: srcId, toId: nId, type: 'marriage', label: '', notes: [] };
        updateAll([...nodes, newN as GenNode], [...edges, newE], groups);
        setSelectedNodeIds([nId]);
    };
    const addChildToSelection = () => {
        if (selectedEdgeIds.length === 1) {
            const edge = edges.find(e => e.id === selectedEdgeIds[0]);
            if (edge && RELATION_CATEGORIES["Struttura / Coppia"].includes(edge.type)) {
                const p1 = nodes.find(n => n.id === edge.fromId); const p2 = nodes.find(n => n.id === edge.toId);
                if (!p1 || !p2) return;
                const nId = generateId();
                const newN = { id: nId, x: snap((p1.x + p2.x) / 2), y: snap(Math.max(p1.y, p2.y) + 150), gender: 'M', name: 'Figlio', birthDate: '', deceased: false, indexPerson: false, substanceAbuse: false, mentalIssue: false, physicalIssue: false, recovery: false, gayLesbian: false, notes: [] };
                const e1 = { id: generateId(), fromId: edge.fromId, toId: nId, type: 'child-bio', label: '', notes: [] }; const e2 = { id: generateId(), fromId: edge.toId, toId: nId, type: 'child-bio', label: '', notes: [] };
                updateAll([...nodes, newN as GenNode], [...edges, e1, e2], groups); setSelectedNodeIds([nId]); setSelectedEdgeIds([]); return;
            }
        }
        if (selectedNodeIds.length === 1) {
            const srcId = selectedNodeIds[0]; const srcNode = nodes.find(n => n.id === srcId); if (!srcNode) return;
            const marriage = findMarriageEdge(srcId, edges); const nId = generateId();
            const newN = { id: nId, x: snap(srcNode.x), y: snap(srcNode.y + 150), gender: 'M', name: 'Figlio', birthDate: '', deceased: false, indexPerson: false, substanceAbuse: false, mentalIssue: false, physicalIssue: false, recovery: false, gayLesbian: false, notes: [] };
            const newEdgesList = [{ id: generateId(), fromId: srcId, toId: nId, type: 'child-bio', label: '', notes: [] }];
            if (marriage) { const spouseId = marriage.fromId === srcId ? marriage.toId : marriage.fromId; newEdgesList.push({ id: generateId(), fromId: spouseId, toId: nId, type: 'child-bio', label: '', notes: [] }); }
            updateAll([...nodes, newN as GenNode], [...edges, ...newEdgesList], groups); setSelectedNodeIds([nId]);
        } else { alert("Seleziona una coppia o un genitore"); }
    };


    // --- FINE NUOVO CODICE ---



    // --- AUTO LAYOUT V33 (Physics Relaxation & Constraint Solver) ---
    const autoLayout = () => {
        // Lavora SEMPRE sulle copie: mutare gli oggetti dello stato React è vietato
        // e le posizioni calcolate finirebbero perse (updateNodes applica allNodes)
        const allNodes = JSON.parse(JSON.stringify(nodes)) as GenNode[];
        const scopeNodes = selectedNodeIds.length > 0 ? allNodes.filter(n => selectedNodeIds.includes(n.id)) : allNodes;
        if (scopeNodes.length === 0) return;

        const nodeMap = new Map(allNodes.map(n => [n.id, n]));

        // Costanti
        const LEVEL_H = 180;
        const NODE_W = 60;
        const SPOUSE_GAP = 80;     // Distanza fissa tra partner
        const MIN_NODE_GAP = 100;  // Distanza minima tra persone diverse
        const ITERATIONS = 250;    // Numero cicli di simulazione

        // --- HELPERS ---
        const getSpouses = (id: string) => edges
            .filter(e => (e.fromId === id || e.toId === id) && RELATION_CATEGORIES["Struttura / Coppia"].includes(e.type))
            .map(e => e.fromId === id ? e.toId : e.fromId);

        const getParents = (cId: string) => {
            const pEdges = edges.filter(e => e.toId === cId && e.type.startsWith('child'));
            return [...new Set(pEdges.map(e => e.fromId))];
        };

        const getChildren = (pIds: string[]) => {
            const cEdges = edges.filter(e => pIds.includes(e.fromId) && e.type.startsWith('child'));
            const cIds = [...new Set(cEdges.map(e => e.toId))];
            return cIds; // Non ordiniamo qui, lasciamo che la fisica decida
        };

        // 1. LIVELLI RIGIDI (Bottom-Up)
        const generations = new Map<string, number>();
        scopeNodes.forEach(n => generations.set(n.id, -1));

        const calcHeight = (id: string, visited = new Set<string>()): number => {
            if (visited.has(id)) return 0;
            const g = generations.get(id);
            if (g === undefined) return 0; // Nodo fuori dallo scope selezionato: evita NaN
            if (g !== -1) return g;
            visited.add(id);

            const children = getChildren([id]);
            const spouses = getSpouses(id);

            let maxChildH = -1;
            const allChildren = new Set(children);
            spouses.forEach(s => getChildren([s]).forEach(c => allChildren.add(c)));

            if (allChildren.size > 0) {
                const chHeights = Array.from(allChildren).map(c => calcHeight(c, new Set(visited)));
                maxChildH = Math.max(...chHeights);
            }

            const myHeight = maxChildH + 1;
            generations.set(id, myHeight);
            return myHeight;
        };

        scopeNodes.forEach(n => calcHeight(n.id));

        // Sincronizza livelli coniugi (Devono essere identici)
        let changed = true;
        while (changed) {
            changed = false;
            scopeNodes.forEach(n => {
                const h1 = generations.get(n.id) || 0;
                getSpouses(n.id).forEach(s => {
                    const h2 = generations.get(s) || 0;
                    if (h1 !== h2) {
                        const max = Math.max(h1, h2);
                        generations.set(n.id, max);
                        generations.set(s, max);
                        changed = true;
                    }
                });
            });
        }

        const maxGen = Math.max(...Array.from(generations.values()));
        const levels = new Map<string, number>();
        generations.forEach((g, id) => levels.set(id, maxGen - g));

        // 2. INIZIALIZZAZIONE X
        // Partiamo da una posizione sparsa per evitare collisioni immediate
        // Ordiniamo un po' per data di nascita per aiutare la convergenza
        const sortedByAge = [...scopeNodes].sort((a, b) => extractYear(a.birthDate || '') - extractYear(b.birthDate || ''));
        sortedByAge.forEach((n, i) => {
            n.x = i * (NODE_W + 20); // Spread iniziale
        });

        // 3. SIMULAZIONE FISICA (Relaxation Loop)
        for (let iter = 0; iter < ITERATIONS; iter++) {

            // A. FORZE DI ATTRAZIONE (Elastici)
            // Ogni nodo vuole stare vicino ai suoi parenti
            const moves = new Map<string, number>();

            scopeNodes.forEach(n => {
                let targetX = 0;
                let count = 0;

                // 1. Attrazione verso Genitori
                const parents = getParents(n.id);
                parents.forEach(pId => {
                    const p = nodeMap.get(pId);
                    if (p) { targetX += p.x; count++; }
                });

                // 2. Attrazione verso Figli
                const children = getChildren([n.id]);
                children.forEach(cId => {
                    const c = nodeMap.get(cId);
                    if (c) { targetX += c.x; count++; }
                });

                // 3. Attrazione verso Coniugi (Soft - il vincolo Hard è dopo)
                const spouses = getSpouses(n.id);
                spouses.forEach(sId => {
                    const s = nodeMap.get(sId);
                    if (s) { targetX += s.x; count++; }
                });

                if (count > 0) {
                    const avg = targetX / count;
                    // Smorzamento (Damping): ci muoviamo solo di una percentuale verso il target
                    // per evitare oscillazioni. Alpha diminuisce col tempo.
                    const alpha = 0.5 * (1 - iter / ITERATIONS);
                    moves.set(n.id, (avg - n.x) * alpha);
                }
            });

            // Applica movimenti
            scopeNodes.forEach(n => {
                if (moves.has(n.id)) n.x += moves.get(n.id)!;
            });

            // B. VINCOLI RIGIDI CONIUGI (Hard Constraints)
            // Marito e Moglie devono stare a distanza fissa SPOUSE_GAP
            // E il maschio preferibilmente a sinistra
            const processedSpouses = new Set<string>();
            scopeNodes.forEach(n => {
                if (processedSpouses.has(n.id)) return;

                const spouses = getSpouses(n.id);
                if (spouses.length > 0) {
                    // Prendi il nucleo familiare
                    const group = [n.id, ...spouses];
                    group.forEach(g => processedSpouses.add(g));

                    // Ordina: M a sinistra
                    group.sort((a, b) => {
                        const gA = nodeMap.get(a)?.gender; const gB = nodeMap.get(b)?.gender;
                        if (gA === 'M' && gB !== 'M') return -1;
                        if (gA !== 'M' && gB === 'M') return 1;
                        return 0;
                    });

                    // Calcola il centro attuale del gruppo
                    const avgX = group.reduce((sum, id) => sum + nodeMap.get(id)!.x, 0) / group.length;

                    // Riposiziona rigidamente attorno al centro
                    const totalW = (group.length - 1) * SPOUSE_GAP;
                    let startX = avgX - totalW / 2;

                    group.forEach((id, idx) => {
                        const node = nodeMap.get(id)!;
                        node.x = startX + (idx * SPOUSE_GAP);
                    });
                }
            });

            // C. RISOLUZIONE COLLISIONI (Repulsion)
            // Nodi sullo stesso livello non devono sovrapporsi
            // Raggruppa per livello
            const nodesByLevel = new Map<number, GenNode[]>();
            scopeNodes.forEach(n => {
                const lvl = levels.get(n.id) || 0;
                if (!nodesByLevel.has(lvl)) nodesByLevel.set(lvl, []);
                nodesByLevel.get(lvl)!.push(n);
            });

            nodesByLevel.forEach((levelNodes) => {
                // Ordina per X corrente
                levelNodes.sort((a, b) => a.x - b.x);

                // Spingi via i vicini
                for (let i = 0; i < levelNodes.length - 1; i++) {
                    const n1 = levelNodes[i];
                    const n2 = levelNodes[i + 1];

                    const dist = n2.x - n1.x;
                    if (dist < MIN_NODE_GAP) {
                        // Troppo vicini! Spingi
                        const push = (MIN_NODE_GAP - dist) / 2;
                        n1.x -= push;
                        n2.x += push;
                    }
                }
            });
        }

        // 4. APPLICAZIONE FINALE
        // Centra tutto nello schermo
        const finalXs = scopeNodes.map(n => n.x);
        const minX = Math.min(...finalXs);
        const maxX = Math.max(...finalXs);
        const centerShift = CENTER_POS - (minX + maxX) / 2;

        scopeNodes.forEach(n => {
            n.x = Math.round((n.x + centerShift) / SNAP_SIZE) * SNAP_SIZE;
            const lvl = levels.get(n.id) || 0;
            n.y = Math.round((CENTER_POS + lvl * LEVEL_H) / SNAP_SIZE) * SNAP_SIZE;
        });

        updateNodes(allNodes);
    };

    // Layout Genogramma secondo Carter & McGoldrick (deterministico)
    // Punti intermedi delle relazioni quando le persone si spostano in blocco:
    // 'trasla' li sposta della media degli spostamenti dei due estremi (piccoli
    // aggiustamenti), 'azzera' li toglie dove un estremo si è mosso (layout completo).
    const puntiDopoSpostamento = (eds: RelationEdge[], prima: GenNode[], dopo: GenNode[], modo: 'trasla' | 'azzera') => {
        const p0 = new Map(prima.map(n => [n.id, n])), p1 = new Map(dopo.map(n => [n.id, n]));
        const delta = (id: string) => { const a = p0.get(id), b = p1.get(id); return a && b ? { x: b.x - a.x, y: b.y - a.y } : { x: 0, y: 0 }; };
        return eds.map(e => {
            if (!e.waypoints?.length) return e;
            const a = delta(e.fromId), b = delta(e.toId);
            if (!a.x && !a.y && !b.x && !b.y) return e;
            if (modo === 'azzera') return { ...e, waypoints: undefined };
            const dx = (a.x + b.x) / 2, dy = (a.y + b.y) / 2;
            return { ...e, waypoints: e.waypoints.map(w => ({ x: w.x + dx, y: w.y + dy })) };
        });
    };

    // Dopo il layout C&M, che usa distanze uniformi, si fa spazio dove i nomi
    // si coprono e si collocano accanto ai loro collegati le persone fuori
    // dalla struttura (terapeuta, amici): vedi layout/declutter.ts.
    const autoLayoutCM = () => {
        const { positions, warnings } = computeGenogramLayout(nodes, edges, { centerX: CENTER_POS, centerY: CENTER_POS, snap: SNAP_SIZE });
        if (positions.size === 0) { alert("Nessuna struttura familiare da disporre (servono relazioni di coppia o figli)."); return; }
        const laid = nodes.map(n => { const p = positions.get(n.id); return p ? { ...n, x: p.x, y: p.y } : n; });
        const d = declutterLayout(laid, edges, stickyNotes, { snap: snapToGrid ? SNAP_SIZE : 0, recenter: true, satellites: 'all', groups: groups.filter(g => !g.hidden), previous: nodes });
        const finali = laid.map(n => { const p = d.positions.get(n.id)!; return { ...n, x: p.x, y: p.y }; });
        updateAll(
            finali,
            // dopo un layout completo i punti intermedi messi per aggirare la
            // vecchia disposizione non hanno più senso: la linea torna dritta
            puntiDopoSpostamento(edges, nodes, finali, 'azzera'), groups,
            stickyNotes.map(sn => { const p = d.notes.get(sn.id); return p ? { ...sn, x: p.x, y: p.y } : sn; }),
        );
        if (warnings.length) console.warn('Layout C&M:', warnings);
        setTimeout(fitView, 60);
    };

    // Rende visibile tutto senza rifare il layout: fa spazio solo dove due
    // persone (con i loro nomi) si coprono, e sposta satelliti e note solo se
    // coprono qualcosa. Rispetta una disposizione fatta a mano.
    const evitaSovrapposizioni = () => {
        const d = declutterLayout(nodes, edges, stickyNotes, { snap: snapToGrid ? SNAP_SIZE : 0, recenter: false, satellites: 'overlapping', groups: groups.filter(g => !g.hidden) });
        if (d.moved === 0) { setLiveMessage('Nessuna sovrapposizione da risolvere'); return; }
        const finali = nodes.map(n => { const p = d.positions.get(n.id)!; return { ...n, x: p.x, y: p.y }; });
        updateAll(
            finali,
            puntiDopoSpostamento(edges, nodes, finali, 'trasla'), groups,
            stickyNotes.map(sn => { const p = d.notes.get(sn.id); return p ? { ...sn, x: p.x, y: p.y } : sn; }),
        );
        setLiveMessage(d.moved === 1 ? 'Spostato 1 elemento per evitare sovrapposizioni' : `Spostati ${d.moved} elementi per evitare sovrapposizioni`);
        setTimeout(fitView, 60);
    };

    const centerView = () => { setZoom(1); if (containerRef.current) { containerRef.current.scrollTo({ left: CENTER_POS - containerRef.current.clientWidth / 2, top: CENTER_POS - containerRef.current.clientHeight / 2, behavior: 'smooth' }); } };

    // Zoom-to-fit: inquadra tutto il contenuto con un click
    const inquadra = (opts: { maxZoom: number, minZoom: number, smooth: boolean }) => {
        const c = containerRef.current; if (!c) return;
        const b = contentBoundsOf(nodesRef.current, groupsRef.current, stickyNotesRef.current);
        const pad = 100;
        const w = (b.maxX - b.minX) + pad * 2;
        const h = (b.maxY - b.minY) + pad * 2;
        const newZoom = Math.min(opts.maxZoom, Math.max(opts.minZoom, Math.min(c.clientWidth / w, c.clientHeight / h)));
        setZoom(newZoom);
        // Lo scale ha origine in CENTER_POS: un punto grafo (x,y) appare a CENTER_POS + (x - CENTER_POS) * zoom
        const cx = CENTER_POS + ((b.minX + b.maxX) / 2 - CENTER_POS) * newZoom;
        const cy = CENTER_POS + ((b.minY + b.maxY) / 2 - CENTER_POS) * newZoom;
        c.scrollTo({ left: cx - c.clientWidth / 2, top: cy - c.clientHeight / 2, behavior: opts.smooth ? 'smooth' : 'auto' });
    };
    const fitView = () => inquadra({ maxZoom: 3, minZoom: 0.2, smooth: true });

    // Confini del contenuto (persone con i loro nomi, gruppi, note). Riceve i
    // dati invece di leggerli dallo stato: l'inquadratura chiamata subito
    // dopo un layout ha in mano lo stato PRIMA dell'aggiornamento, e
    // inquadrava le posizioni vecchie lasciando fuori metà del disegno.
    const contentBoundsOf = (nodes: GenNode[], groups: NodeGroup[], stickyNotes: StickyNoteData[]) => {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

        if (nodes.length === 0 && stickyNotes.length === 0) {
            return { minX: CENTER_POS - 400, minY: CENTER_POS - 300, maxX: CENTER_POS + 400, maxY: CENTER_POS + 300 };
        }

        // l'ingombro vero, nome compreso: col solo simbolo un nome lungo sul
        // bordo del disegno finiva tagliato nelle esportazioni
        nodes.forEach(n => {
            const f = nodeFootprint(n);
            minX = Math.min(minX, f.x0); minY = Math.min(minY, f.y0);
            maxX = Math.max(maxX, f.x1); maxY = Math.max(maxY, f.y1);
        });

        // il contorno reale del gruppo (con l'etichetta sopra), non il
        // rettangolo dei membri: il contorno sporge di un padding, e i colli
        // fra membri lontani possono girare attorno a chi sta in mezzo
        groups.forEach(g => {
            if (g.hidden) return;   // un gruppo nascosto non si disegna: non deve allargare l'inquadratura
            const geom = getGroupGeometry(g, nodes);
            if (!geom) return;
            const b = geom.bounds;
            const labelTop = g.showLabel !== false ? (g.labelPos ? g.labelPos.y : geom.top.y - 20) - 18 : b.y0;
            minX = Math.min(minX, b.x0); minY = Math.min(minY, b.y0, labelTop);
            maxX = Math.max(maxX, b.x1); maxY = Math.max(maxY, b.y1);
            if (g.type === 'circumplex') {
                // anche l'icona, che può stare fuori dal contorno: senza questo l'esportazione la taglierebbe
                const gp = glyphPosOf(g, geom);
                minX = Math.min(minX, gp.x); minY = Math.min(minY, gp.y);
                maxX = Math.max(maxX, gp.x + GLYPH_SIZE); maxY = Math.max(maxY, gp.y + GLYPH_SIZE);
            }
        });

        // Le sticky notes fanno parte del contenuto: senza questo venivano
        // TAGLIATE negli export (PNG/SVG/PDF) e ignorate dal fit-view
        stickyNotes.forEach(sn => {
            minX = Math.min(minX, sn.x); minY = Math.min(minY, sn.y);
            maxX = Math.max(maxX, sn.x + (sn.width || 0)); maxY = Math.max(maxY, sn.y + (sn.height || 0));
        });
        return { minX, minY, maxX, maxY };
    };
    const getContentBounds = useCallback(() => contentBoundsOf(nodes, groups, stickyNotes), [nodes, groups, stickyNotes]);

    const getGraphBounds = () => {
        let { minX, minY, maxX, maxY } = getContentBounds();

        // FIX: Legenda in alto a sinistra (Top-Left Corner)
        if (showLegend) {
            // Stima altezza legenda
            const clinicalCount = [nodes.some(n => n.substanceAbuse), nodes.some(n => n.alcoholAbuse), nodes.some(n => n.mentalIssue), nodes.some(n => n.gayLesbian), nodes.some(n => n.behavioralAddiction), nodes.some(n => n.eatingDisorder), nodes.some(n => n.institutionalized), nodes.some(n => n.donorConceived), nodes.some(n => n.immigrationYear), nodes.some(n => n.physicalIssue), nodes.some(n => n.recovery), nodes.some(n => n.disability)].filter(Boolean).length;
            const usedGenders = new Set(nodes.map(n => n.gender)).size + (nodes.some(n => n.deceased) ? 1 : 0) + (nodes.some(n => n.indexPerson) ? 1 : 0) + clinicalCount;
            const usedRels = new Set(edges.map(e => e.type)).size;
            const estimatedH = 80 + (Math.max(usedGenders, usedRels) * 24) + 20;

            // Stessa X usata nel rendering della <Legend> (b.minX - 350),
            // altrimenti negli export la legenda risulta tagliata
            const legX = minX - 350;
            const legY = minY;

            minX = Math.min(minX, legX);
            minY = Math.min(minY, legY);
            maxY = Math.max(maxY, legY + estimatedH);
        }

        const padding = 100;
        return { x: minX - padding, y: minY - padding, w: (maxX - minX) + padding * 2, h: (maxY - minY) + padding * 2 };
    };

    // --- ESPORTAZIONI ANONIME ---
    // Gli pseudonimi si calcolano su TUTTE le persone, così "M." è la stessa
    // persona nel disegno, nel report e nelle mappe. Si applicano alla sola
    // copia da esportare, dopo inlineTextStyles (che accoppia i testi per posizione).
    const pseudoExport = exportAnonimo ? pseudonimi(nodes) : undefined;
    const anonimizzaCopia = (clone: SVGSVGElement) => {
        if (pseudoExport) anonimizzaSvg(clone, pseudoExport, new Map(nodes.map(n => [n.id, n.name])));
    };
    // il titolo del genogramma contiene spesso il cognome della famiglia
    const titoloExport = (anonimo: string, normale: string) => exportAnonimo ? anonimo : normale;
    const restaVisibile = exportAnonimo ? testoLiberoVisibile({ nodes, edges, groups, stickyNotes, lifeCycles }) : [];

    // Export SVG vettoriale: ideale per tesi/articoli, nessuna perdita di qualità
    const downloadSVG = async () => {
        if (!svgRef.current) return;
        const bounds = getGraphBounds();
        const svgClone = svgRef.current.cloneNode(true) as SVGSVGElement;
        inlineTextStyles(svgClone, svgRef.current);
        anonimizzaCopia(svgClone);
        svgClone.querySelectorAll('[data-ui="1"]').forEach(el => el.remove());   // maniglie e controlli: non fanno parte del disegno
        const gElement = svgClone.querySelector('g');
        if (gElement) {
            gElement.setAttribute('transform', '');
            gElement.style.transform = '';
        }
        svgClone.setAttribute('viewBox', `${bounds.x} ${bounds.y} ${bounds.w} ${bounds.h}`);
        svgClone.setAttribute('width', `${bounds.w}`);
        svgClone.setAttribute('height', `${bounds.h}`);

        copiaTemaInSvg(svgClone, svgRef.current);
        await embedFonts(svgClone);
        const svgData = new XMLSerializer().serializeToString(svgClone);
        const blob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${titoloExport('genogramma', metaTitle || 'genogramma')}.svg`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const downloadImage = async (format: 'png' | 'jpeg') => {
        if (!svgRef.current) return;
        const bounds = getGraphBounds();
        const scaleFactor = exportScale;

        const svgClone = svgRef.current.cloneNode(true) as SVGSVGElement;
        inlineTextStyles(svgClone, svgRef.current);
        anonimizzaCopia(svgClone);
        svgClone.querySelectorAll('[data-ui="1"]').forEach(el => el.remove());   // maniglie e controlli: non fanno parte del disegno
        const gElement = svgClone.querySelector('g');
        if (gElement) {
            gElement.setAttribute('transform', '');
            gElement.style.transform = '';
        }

        svgClone.setAttribute('viewBox', `${bounds.x} ${bounds.y} ${bounds.w} ${bounds.h}`);
        svgClone.setAttribute('width', `${bounds.w * scaleFactor}`);
        svgClone.setAttribute('height', `${bounds.h * scaleFactor}`);

        // Un SVG disegnato come immagine non può caricare font esterni: vanno
        // incorporati, altrimenti il PNG ricade nel carattere di sistema.
        copiaTemaInSvg(svgClone, svgRef.current);
        notaInTestoSvg(svgClone);
        await embedFonts(svgClone);
        const svgData = new XMLSerializer().serializeToString(svgClone);
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        const img = new Image();
        const svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
        const url = URL.createObjectURL(svgBlob);

        // Nome file
        const now = new Date();
        const fileName = `${titoloExport('genogramma', metaTitle.replace(/\s+/g, '_'))}_${now.toISOString().slice(0, 10)}.${format}`;

        img.onload = async () => {
            // il caricamento dell'immagine non garantisce che i font incorporati
            // siano già decodificati: senza, il primo disegno può usare il ripiego
            try { await img.decode(); } catch { /* decode non supportato: si disegna comunque */ }
            canvas.width = bounds.w * scaleFactor;
            canvas.height = bounds.h * scaleFactor;

            if (ctx) {
                ctx.font = '12px sans-serif';
                // con i temi PsyDiary anche il PNG ha la carta del tema (nello scuro, trasparente non si leggerebbe)
                if (format === 'jpeg' || currentTheme.stile) {
                    ctx.fillStyle = currentTheme.stile ? currentTheme.colors.bgMain : (darkMode ? '#111827' : '#ffffff');
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                }
                ctx.drawImage(img, 0, 0);

                canvas.toBlob(async (blob) => {
                    if (!blob) return;

                    // FIX IPAD/MOBILE: Usa Web Share API se disponibile
                    if (navigator.canShare && navigator.share) {
                        try {
                            const file = new File([blob], fileName, { type: `image/${format}` });
                            if (navigator.canShare({ files: [file] })) {
                                await navigator.share({
                                    files: [file],
                                    title: titoloExport('Genogramma', metaTitle),
                                    text: 'Esportazione Genogramma'
                                });
                                URL.revokeObjectURL(url);
                                return; // Stop qui se condivisione riuscita
                            }
                        } catch (err) {
                            console.warn("Share fallito, provo download classico", err);
                        }
                    }

                    // Fallback Download Classico (PC Desktop)
                    const imgUrl = URL.createObjectURL(blob);
                    const link = document.createElement("a");
                    link.href = imgUrl;
                    link.download = fileName;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    URL.revokeObjectURL(imgUrl);
                    URL.revokeObjectURL(url);

                }, `image/${format}`, 1.0);
            }
        };
        img.src = url;
    };

    const printVectorPDF = async () => {
        // la finestra si apre subito, nel gesto dell'utente: dopo un await i
        // browser la bloccherebbero come popup
        const w = window.open('', '_blank');
        if (w && svgRef.current) {
            const bounds = getGraphBounds();

            // Clona l'SVG
            const svgClone = svgRef.current.cloneNode(true) as SVGSVGElement;
            inlineTextStyles(svgClone, svgRef.current);
            anonimizzaCopia(svgClone);
            svgClone.querySelectorAll('[data-ui="1"]').forEach(el => el.remove());   // maniglie e controlli: non fanno parte del disegno

            // 1. Determina il colore di sfondo attuale
            const bgColor = currentTheme.stile ? currentTheme.colors.bgMain : (darkMode ? '#111827' : '#ffffff'); // gray-900 vs white

            // 2. Crea un rettangolo di sfondo
            const bgRect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
            bgRect.setAttribute('x', String(bounds.x));
            bgRect.setAttribute('y', String(bounds.y));
            bgRect.setAttribute('width', String(bounds.w));
            bgRect.setAttribute('height', String(bounds.h));
            bgRect.setAttribute('fill', bgColor);

            // 3. Inseriscilo come PRIMO elemento (sotto a tutto)
            if (svgClone.firstChild) {
                svgClone.insertBefore(bgRect, svgClone.firstChild);
            } else {
                svgClone.appendChild(bgRect);
            }

            svgClone.setAttribute('viewBox', `${bounds.x} ${bounds.y} ${bounds.w} ${bounds.h}`);
            svgClone.setAttribute('width', `${bounds.w}px`);
            svgClone.setAttribute('height', `${bounds.h}px`);

            const gElement = svgClone.querySelector('g');
            if (gElement) {
                gElement.setAttribute('transform', '');
                gElement.style.transform = '';
            }

            svgClone.style.display = 'block';
            svgClone.style.overflow = 'visible';

            copiaTemaInSvg(svgClone, svgRef.current);
            await embedFonts(svgClone);
            const svgHtml = new XMLSerializer().serializeToString(svgClone);

            w.document.write(`
                <!DOCTYPE html>
                <html>
                <head>
                    <title>${titoloExport('Genogramma', metaTitle)} - Vettoriale</title>
                    <style>
                        @page { 
                            size: ${bounds.w}px ${bounds.h}px; 
                            margin: 0; 
                        }
                        body { 
                            margin: 0; 
                            padding: 0; 
                            width: ${bounds.w}px;
                            height: ${bounds.h}px;
                            overflow: hidden;
                            background-color: ${bgColor};
                            /* FORZA STAMPA COLORI SFONDO */
                            -webkit-print-color-adjust: exact; 
                            print-color-adjust: exact;
                        }
                        svg { 
                            width: 100%; 
                            height: 100%; 
                            display: block;
                        }
                        /* FIX FONT */
                        text { 
                            font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important; 
                        }
                    </style>
                </head>
                <body>
                    ${svgHtml}
                </body>
                </html>
            `);

            w.document.close();
            w.onload = () => {
                setTimeout(() => {
                    w.focus();
                    w.print();
                }, 500);
            };
        }
    };

    // --- FUNZIONE GENERAZIONE HTML AGGIORNATA ---
    const generateReportHTML = (nodes: GenNode[], edges: RelationEdge[], groups: NodeGroup[], options: ReportOptions) => {
        // 1. Filtra le persone
        const peopleToInclude = nodes.filter(n => {
            if (options.onlyPeopleWithNotes) {
                return n.notes && n.notes.length > 0;
            }
            return true;
        });

        if (peopleToInclude.length === 0) return '<div style="padding:20px; text-align:center; color:#666;">Nessuna persona corrisponde ai criteri selezionati.</div>';

        return peopleToInclude.map(n => {
            // --- CALCOLO RELAZIONI (Rimane invariato) ---
            const spouses = edges.filter(e => (e.fromId === n.id || e.toId === n.id) && RELATION_CATEGORIES["Struttura / Coppia"].includes(e.type))
                .map(e => { const partnerId = e.fromId === n.id ? e.toId : e.fromId; const p = nodes.find(x => x.id === partnerId); const conf = BASE_REL_CONFIG[e.type]; return p ? `<b>${p.name}</b> (${conf.label})` : null; }).filter(Boolean).join(', ');

            const children = edges.filter(e => e.fromId === n.id && e.type.startsWith('child'))
                .map(e => { const c = nodes.find(x => x.id === e.toId); return c ? c.name : null; }).filter(Boolean).join(', ');

            const others = edges.filter(e => (e.fromId === n.id || e.toId === n.id) && !RELATION_CATEGORIES["Struttura / Coppia"].includes(e.type) && !e.type.startsWith('child'))
                .map(e => { const otherId = e.fromId === n.id ? e.toId : e.fromId; const otherNode = nodes.find(x => x.id === otherId); const otherGroup = !otherNode ? groups.find(g => g.id === otherId) : null; const name = otherNode ? otherNode.name : (otherGroup ? `Gruppo: ${otherGroup.label}` : 'Sconosciuto'); const conf = BASE_REL_CONFIG[e.type] || { label: e.type }; return `<li>${conf.label} con <b>${name}</b>${e.notes.length ? ` (Note: ${e.notes.map(x => x.text).join('; ')})` : ''}</li>`; }).join('');

            const userGroups = groups.filter(g => g.memberIds.includes(n.id)).map(g => g.label).join(', ');

            // --- NUOVA LOGICA DETTAGLI ANAGRAFICI ---
            let detailsParts = [];
            if (options.showGender) detailsParts.push(n.gender);
            if (options.showBirthDate && n.birthDate) detailsParts.push(n.birthDate);
            if (options.showBirthDate && n.deceased && n.deathDate) detailsParts.push(`† ${n.deathDate}`);
            if (n.profession) detailsParts.push(n.profession);
            if (n.immigrationYear) detailsParts.push(`immigrato/a ${n.immigrationYear}`);
            if (n.education) detailsParts.push(n.education);
            if (n.religion) detailsParts.push(n.religion);
            if (n.ethnicity) detailsParts.push(n.ethnicity);
            if (n.deceased && n.causeOfDeath) detailsParts.push(`causa: ${n.causeOfDeath}`);
            if (options.showAge && n.birthDate) detailsParts.push(n.deceased && n.deathDate ? `${calculateAgeAtDeath(n.birthDate, n.deathDate)} anni (al decesso)` : `${calculateAge(n.birthDate)} anni`);

            const detailsString = detailsParts.length > 0 ? `<small style="font-weight:normal; color:#666;">(${detailsParts.join(', ')})</small>` : '';

            // --- COSTUZIONE HTML ---
            let clinicalInfo = [];
            if (n.deceased) clinicalInfo.push("Deceduto");
            if (n.indexPerson) clinicalInfo.push("Paziente Designato");
            if (n.substanceAbuse) clinicalInfo.push("Abuso Droghe/Sostanze");
            if (n.alcoholAbuse) clinicalInfo.push("Abuso Alcol");
            if (n.mentalIssue) clinicalInfo.push("Problema Psicologico");
            if (n.physicalIssue) clinicalInfo.push("Problema Fisico");
            if (n.gayLesbian) clinicalInfo.push("Omosessuale");
            if (n.behavioralAddiction) clinicalInfo.push("Dipendenza Comportamentale");
            if (n.eatingDisorder) clinicalInfo.push("Disturbo Alimentare");
            if (n.institutionalized) clinicalInfo.push("Istituzionalizzato");
            if (n.donorConceived) clinicalInfo.push("Nato/a da PMA/donazione");
            if (n.physicalIssue) clinicalInfo.push("Problema Fisico");
            if (n.recovery) clinicalInfo.push("In Recovery");
            if (n.disability) clinicalInfo.push("Disabilità");

            return `
            <div class="person-card">
                <h3>${n.name} ${detailsString}</h3>
                
                ${options.showClinical && clinicalInfo.length > 0 ? `<p class="clinical-tags"><strong>Clinica:</strong> ${clinicalInfo.join(', ')}</p>` : ''}

                ${options.showGroups && userGroups ? `<p><strong>Gruppi:</strong> ${userGroups}</p>` : ''}
                
                ${options.showFamily && (spouses || children) ? `
                    <div style="margin-top:10px; padding-top:10px; border-top:1px solid #eee;">
                        ${spouses ? `<p><strong>Partner:</strong> ${spouses}</p>` : ''}
                        ${children ? `<p><strong>Figli:</strong> ${children}</p>` : ''}
                    </div>
                ` : ''}

                ${options.showRelations && others ? `<p><strong>Altre Relazioni:</strong></p><ul>${others}</ul>` : ''}
                
                ${options.showNotes && n.notes.length > 0 ? `<div class="notes-section"><strong>Diario Clinico:</strong><ul>${n.notes.map(note => `<li><span class="note-date">${note.date}</span>: ${note.text}</li>`).join('')}</ul></div>` : ''}
            </div>
          `;
        }).join('');
    };

    const stampaCiclo = (ciclo: LifeCycle) => {
        const w = window.open('', '_blank');
        if (!w) return;
        // nodesRef: comprende chi è stato appena creato salvando la bozza
        const pseudo = exportAnonimo ? pseudonimi(nodesRef.current) : undefined;
        w.document.write(documentoCicloHtml(ciclo, { persone: nodesRef.current, gruppi: groups, pseudo }));
        w.document.close();
        setTimeout(() => { w.focus(); w.print(); }, 300);
    };

    // --- FUNZIONE STAMPA PDF (CORRETTA E VISIBILE) ---
    // Sostituisci tutto il blocco errato "const printPDF..." con questo:

    const executePrintPDF = async (options: ReportOptions) => {
        const w = window.open('', '_blank');
        if (w && svgRef.current) {
            const bounds = getGraphBounds();
            const svgClone = svgRef.current.cloneNode(true) as SVGSVGElement;
            inlineTextStyles(svgClone, svgRef.current);
            anonimizzaCopia(svgClone);
            svgClone.querySelectorAll('[data-ui="1"]').forEach(el => el.remove());   // maniglie e controlli: non fanno parte del disegno

            // Reset trasformazioni per la stampa
            const gElement = svgClone.querySelector('g');
            if (gElement) {
                gElement.setAttribute('transform', '');
                gElement.style.transform = '';
            }

            svgClone.setAttribute('viewBox', `${bounds.x} ${bounds.y} ${bounds.w} ${bounds.h}`);
            svgClone.setAttribute('width', '100%');
            // Altezza fissa per la prima pagina, il resto scorre
            svgClone.setAttribute('height', '50vh');

            copiaTemaInSvg(svgClone, svgRef.current);
            await embedFonts(svgClone);
            const svgHtml = new XMLSerializer().serializeToString(svgClone);

            // Genera il contenuto testuale usando le opzioni
            // report su una copia con i nomi sostituiti: relazioni, figli, partner e membri
            // di Olson li leggono tutti da qui
            const nodesExport = pseudoExport ? nodes.map(n => ({ ...n, name: pseudoExport.get(n.id) ?? n.name })) : nodes;
            const reportHtml = generateReportHTML(nodesExport, edges, groups, options);
            // Il circonflesso valuta il SISTEMA, non le singole persone: una sezione
            // sola, con i membri, invece della stessa riga ripetuta nella scheda di
            // ciascuno. Ci sono anche i gruppi nascosti nel disegno: nasconderli
            // serve a non affollare il canvas, la valutazione resta clinica.
            const olsonGroups = groups.filter(g => g.type === 'circumplex');
            const olsonHtml = (options.showGroups && olsonGroups.length > 0)
                ? `<h2 style="margin-top:24px">Circonflesso di Olson</h2>` + olsonGroups.map(g => {
                    const membri = nodesExport.filter(n => g.memberIds.includes(n.id)).map(n => n.name || 'Senza nome').join(', ');
                    const data = g.circumplex?.date ? ` <span style="color:#666">(valutazione del ${g.circumplex.date})</span>` : '';
                    return `<div class="person-card"><h3>${g.label}${data}</h3><p>${descriviCircumplex(g.circumplex ?? VALORI_INIZIALI)}</p><p style="color:#666">Membri: ${membri}</p></div>`;
                }).join('')
                : '';
            const mapsHtml = (options.showMaps && structuralMaps.length > 0)
                ? `<h2 style="margin-top:24px">Mappe Strutturali (Minuchin)</h2>` + structuralMaps.map(mp =>
                    `<div class="person-card"><h3>${mp.label}</h3>${mapToSvgString(mp, nodes, pseudoExport)}</div>`).join('')
                : '';

            const cicliHtml = options.showLifeCycles !== false
                ? sezioneCicliHtml(lifeCycles, { persone: nodes, gruppi: groups, pseudo: pseudoExport })
                : '';

            // Genera Legenda (Recuperata dai dati attuali)
            const usedRelTypes = Array.from(new Set(edges.map(e => e.type)));
            const usedGenders = Array.from(new Set(nodes.map(n => n.gender)));

            const renderLegendLine = (type: string) => {
                // Generazione SVG raw per PDF
                const config = BASE_REL_CONFIG[type] || BASE_REL_CONFIG['custom'];
                if (!config) return '';
                let color = config.color;
                if (config.renderType.includes('hostile') || config.renderType.includes('triple-zigzag') || config.lineStyle === 'zigzag-thick') color = '#ef4444';

                let actualEndX = 30;

                const hasEndArrow = (config.renderType.includes('arrow') && !config.renderType.includes('center') && config.renderType !== 'double-arrow-inward') || config.renderType === 'triple-zigzag-center-arrow';
                if (hasEndArrow) actualEndX -= 6;

                let pathD = `M 0 7 L ${actualEndX} 7`;
                if (config.lineStyle.startsWith('zigzag')) pathD = config.lineStyle === 'zigzag-soft' ? getZigZagPath(0, 7, actualEndX, 7, 2, 7) : getZigZagPath(0, 7, actualEndX, 7, 3, 8);

                const strokeDash = config.lineStyle === 'dashed' ? 'stroke-dasharray="4,2"' : (config.lineStyle === 'dotted' ? 'stroke-dasharray="1,2"' : (config.lineStyle === 'zigzag-soft' ? 'stroke-dasharray="4,2"' : ''));
                const strokeW = config.lineStyle.startsWith('zigzag') ? "1.5" : "2";

                let baseHtml = `<path d="${pathD}" stroke="${color}" stroke-width="${strokeW}" ${strokeDash} fill="none" />`;

                if (type === 'best-friend') baseHtml += `<g><path d="${pathD}" stroke="${color}" stroke-width="1" transform="translate(0, 3)" fill="none"/><path d="${pathD}" stroke="${color}" stroke-width="1" transform="translate(0, -3)" fill="none"/></g>`;
                else if (config.renderType === 'fusion' || config.renderType === 'triple') baseHtml += `<g><path d="${pathD}" stroke="${color}" stroke-width="1" transform="translate(0, 3)" fill="none"/><path d="${pathD}" stroke="${color}" stroke-width="1" transform="translate(0, -3)" fill="none"/></g>`;
                else if (config.renderType === 'double' || config.renderType === 'double-zigzag') baseHtml += `<path d="${pathD}" stroke="${color}" stroke-width="1" transform="translate(0, 3)" fill="none" ${strokeDash}/>`;

                if (config.renderType === 'double-arrow-inward') {
                    const x1 = actualEndX * 0.3; const x2 = actualEndX * 0.7;
                    baseHtml += `<polygon points="4,-4 -4,0 4,4" fill="${color}" transform="translate(${x1}, 7)" />`;
                    baseHtml += `<polygon points="-4,-4 4,0 -4,4" fill="${color}" transform="translate(${x2}, 7)" />`;
                } else if (hasEndArrow) {
                    baseHtml += `<polygon points="-5,-4 5,0 -5,4" fill="${color}" transform="translate(${actualEndX}, 7)" />`;
                }

                return `<svg width="30" height="14" style="vertical-align:middle; margin-right:5px; overflow:visible">${baseHtml}</svg>`;
            };

            const renderGenderIcon = (g: string) => {
                let s = g === 'M' ? `<rect x="2" y="2" width="12" height="12" stroke="black" fill="white"/>` : `<circle cx="8" cy="8" r="6" stroke="black" fill="white"/>`;
                return `<svg width="16" height="16" style="vertical-align:middle; margin-right:5px">${s}</svg>`;
            };

            const legendHTML = `
              <div style="margin-top: 20px; border: 1px solid #eee; padding: 10px; border-radius: 8px; background: #fcfcfc; page-break-inside: avoid; font-size: 0.8em;">
                  <h4 style="margin:0 0 10px 0;">Legenda Rapida</h4>
                  <div style="display: flex; flex-wrap: wrap; gap: 20px;">
                      <div>${usedGenders.map(g => `<span style="margin-right:10px">${renderGenderIcon(g)} ${g}</span>`).join('')}</div>
                      <div>${usedRelTypes.map(t => `<span style="margin-right:10px">${renderLegendLine(t)} ${BASE_REL_CONFIG[t]?.label || t}</span>`).join('')}</div>
                  </div>
              </div>
          `;

            w.document.write(`
              <html>
              <head>
                  <title>${titoloExport('Genogramma', metaTitle)} - Report</title>
                  <style>
                      body { font-family: 'Segoe UI', sans-serif; padding: 40px; color: #333; max-width: 1000px; margin: 0 auto; background: white; }
                      h1 { border-bottom: 2px solid #3b82f6; padding-bottom: 10px; margin-bottom: 20px; color: #111; }
                      .diagram-container { border: 1px solid #ddd; border-radius: 8px; overflow: hidden; page-break-inside: avoid; margin-bottom: 30px; text-align: center; background: white; }
                      .person-card { background: #f8fafc; padding: 15px; border-radius: 8px; margin-bottom: 15px; border-left: 4px solid #3b82f6; page-break-inside: avoid; box-shadow: 0 1px 2px rgba(0,0,0,0.05); }
                      .person-card h3 { margin: 0 0 5px 0; font-size: 1.1em; color: #1e293b; }
                      .clinical-tags { font-size: 0.85em; color: #e11d48; margin-bottom: 5px; }
                      .notes-section { margin-top: 8px; padding-top: 8px; border-top: 1px dashed #cbd5e1; font-size: 0.9em; background: #fffbeb; padding: 10px; border-radius: 4px; }
                      .note-date { font-weight: bold; color: #b45309; }
                      ul { margin: 5px 0 0 20px; padding: 0; }
                      @media print { body { padding: 0; } }
                  </style>
              </head>
              <body>
                  <h1>${titoloExport('Genogramma', metaTitle)}</h1>
                  <p style="color:#666; font-size:0.9em">Generato il ${new Date().toLocaleDateString()}</p>
                  
                  <div class="diagram-container">
                      ${svgHtml}
                  </div>
                  ${legendHTML}
                  
                  <h2 style="margin-top:30px; border-bottom:1px solid #eee;">Dettaglio Clinico</h2>
                  ${reportHtml}
                  ${olsonHtml}
                  ${mapsHtml}
                  ${cicliHtml}
              </body>
              </html>
          `);
            w.document.close();
            setTimeout(() => { w.focus(); w.print(); }, 500);
        }
    };

    // Persiste i genogrammi importati (localStorage + indice + cloud best-effort):
    // senza questo, l'import spariva al primo reload o refresh remoto
    const persistImportedGenograms = async (items: GenogramMeta[]) => {
        const imported = persistImportedLocally(items, new Set(genograms.map(g => g.id)));
        if (imported.length === 0) return 0;

        if (user && db) {
            const pathPart = customUser ? customUser : user.uid;
            if (pathPart) {
                for (const g of imported) {
                    try { await setDoc(doc(db, 'artifacts', appId, 'users', pathPart, 'genograms', g.id), JSON.parse(JSON.stringify(g)), { merge: true }); } catch { /* offline: resta il salvataggio locale */ }
                }
            }
        }

        setGenograms(prev => [...prev, ...imported]);
        return imported.length;
    };

    const apriNellEditor = (g: GenogramMeta) => {
        setShowMobileSidebar(false);
        setCurrentGenId(g.id);
        setMetaTitle(g.title);
        setMetaCategory(g.category);
        setCustomPresets(g.data?.presets || []);
        resetEditorState(g.data?.nodes || [], g.data?.edges || [], g.data?.groups || [], g.data?.stickyNotes || [], g.data?.structuralMaps || [], g.data?.lifeCycles || []);
        setView('editor');
    };

    // --- PONTE CON PSYDIARY (services/psydiary.ts) ---
    // Invia: apre PsyDiary, che chiede a quale anagrafica allegarlo.
    // Richieste da PsyDiary (#psydiary?…): scegliere un genogramma da mandare,
    // mandare quello collegato ("aggiorna"), o aprirne uno da modificare.
    const [psyRichiesta, setPsyRichiesta] = useState<RichiestaPsyDiary | null>(null);
    const [psyScelta, setPsyScelta] = useState(false);
    const [psyAvviso, setPsyAvviso] = useState('');
    const psyMandato = useRef(false);
    const inviaPsy = async (g: GenogramMeta) => {
        setPsyAvviso(`Apro PsyDiary: scegli lì a quale anagrafica allegare «${g.title}».`);
        const esito = await inviaAPsyDiary(g);
        setPsyAvviso({
            ricevuto: `«${g.title}» è in PsyDiary.`,
            annullato: 'Invio annullato in PsyDiary.',
            chiuso: 'PsyDiary si è chiuso prima di ricevere il genogramma.',
            bloccato: 'Il browser ha bloccato la finestra di PsyDiary: consenti i popup per questo sito.',
        }[esito]);
    };
    const genogrammaCorrente = (): GenogramMeta => ({
        id: currentGenId, title: metaTitle, category: metaCategory, lastModified: Date.now(),
        data: { nodes, edges, groups, presets: customPresets, stickyNotes, structuralMaps, lifeCycles },
    } as GenogramMeta);
    const mandaAPsyDiary = (meta: GenogramMeta) => {
        const r = psyRichiesta;
        if (!r || psyMandato.current) return;
        psyMandato.current = true;
        const full = readFullGenogram(meta);
        setPsyScelta(false); setPsyRichiesta(null);
        setPsyAvviso(`Mando «${full.title}» a PsyDiary…`);
        rispondi(r, full).then(ok => {
            setPsyAvviso(ok ? `«${full.title}» è arrivato in PsyDiary.` : 'PsyDiary non ha confermato: controlla lì se è arrivato.');
            if (ok) setTimeout(() => window.close(), 1200);
        });
    };
    const annullaPsy = () => {
        if (psyRichiesta) rinuncia(psyRichiesta);
        setPsyScelta(false); setPsyRichiesta(null);
        setTimeout(() => window.close(), 300);
    };
    const apriDaPsyDiary = async (g: GenogramMeta) => {
        const qui = readLocalIndex().find(x => x.id === g.id);
        if (qui && (qui.lastModified || 0) > (g.lastModified || 0) &&
            !confirm(`Su questo dispositivo «${qui.title}» è più recente della copia in PsyDiary.\n\nOK: apri la copia di PsyDiary (sostituisce quella del dispositivo).\nAnnulla: apri quella del dispositivo.`)) {
            apriNellEditor(readFullGenogram(qui));
            setPsyAvviso('Aperta la versione del dispositivo. Quando hai finito usa «Invia a PsyDiary».');
            return;
        }
        saveDraftAndIndex({ id: g.id, title: g.title, category: g.category, lastModified: g.lastModified }, JSON.stringify(g));
        if (user && db) {
            const pathPart = customUser ? customUser : user.uid;
            if (pathPart) { try { await setDoc(doc(db, 'artifacts', appId, 'users', pathPart, 'genograms', g.id), JSON.parse(JSON.stringify(g)), { merge: true }); } catch { /* offline */ } }
        }
        setGenograms(prev => [...prev.filter(x => x.id !== g.id), g]);
        apriNellEditor(g);
        setPsyAvviso(`«${g.title}» arriva da PsyDiary. Quando hai finito usa «Invia a PsyDiary».`);
    };
    const apriDaPsyRef = useRef(apriDaPsyDiary);
    apriDaPsyRef.current = apriDaPsyDiary;
    useEffect(() => {
        if (!pontePossibile()) return;
        const leggi = () => {
            const r = richiestaDaPsyDiary();
            if (!r) return;
            window.history.replaceState(window.history.state, '', location.pathname + location.search);
            psyMandato.current = false;
            if (r.modo === 'apri') {
                setPsyAvviso('Ricevo il genogramma da PsyDiary…');
                riceviDaPsyDiary(r).then(g => { if (g) apriDaPsyRef.current(g); else setPsyAvviso('PsyDiary non ha mandato il genogramma.'); });
                return;
            }
            setPsyRichiesta(r);
            setPsyScelta(r.modo === 'scegli');
        };
        leggi();
        window.addEventListener('hashchange', leggi);
        return () => window.removeEventListener('hashchange', leggi);
    }, []);
    // "Aggiorna": il genogramma collegato si manda da sé, appena l'elenco è pronto
    useEffect(() => {
        if (!psyRichiesta || psyRichiesta.modo !== 'aggiorna' || psyScelta) return;
        const meta = genograms.find(g => g.id === psyRichiesta.id) || readLocalIndex().find(g => g.id === psyRichiesta.id);
        if (meta) { mandaAPsyDiary(meta); return; }
        const t = setTimeout(() => {
            setPsyAvviso('Il genogramma collegato non è su questo dispositivo: scegline uno, oppure aprilo da PsyDiary con «Modifica in GenoGram Creator».');
            setPsyScelta(true);
        }, 2500);
        return () => clearTimeout(t);
    }, [psyRichiesta, genograms, psyScelta]);
    const ponteUI = (
        <>
            <ObsidianBridge genograms={genograms} current={()=>currentGenId?genogrammaCorrente():null}/>
            {psyScelta && psyRichiesta && <ScegliPerPsyDiary genograms={genograms} avviso={psyRichiesta.modo === 'aggiorna' ? psyAvviso : undefined} onScegli={mandaAPsyDiary} onAnnulla={annullaPsy} />}
            {psyAvviso && !psyScelta && <AvvisoPonte testo={psyAvviso} onChiudi={() => setPsyAvviso('')} />}
            {modaleCategoria && <CategoryModal category={modaleCategoria.cat}
                onClose={() => setModaleCategoria(null)}
                onSave={(c) => {
                    setCategories(prev => withCategory(prev, c));
                    setCategorieTolte(prev => prev.filter(x => x !== c.id));
                    if (modaleCategoria.assegna) setMetaCategory(c.id);
                    setModaleCategoria(null);
                }}
                onDelete={(c) => {
                    const n = genograms.filter(g => g.category === c.id).length;
                    if (!confirm(`Eliminare la categoria «${c.label}»?${n ? ` I suoi ${n} genogrammi finiscono in «Altro» (restano dove sono).` : ''}`)) return;
                    setCategories(prev => prev.filter(x => x.id !== c.id));
                    setCategorieTolte(prev => [...prev, c.id]);
                    if (filterCategory === c.id) setFilterCategory('ALL');
                    setModaleCategoria(null);
                }} />}
        </>
    );

    const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]; if (!file) return;
        const reader = new FileReader();
        reader.onload = async (ev) => {
            try {
                const data = JSON.parse(ev.target?.result as string);
                // Supporta sia il backup completo (array) che il singolo genogramma (oggetto)
                const items = Array.isArray(data) ? data : [data];
                const count = await persistImportedGenograms(items);
                alert(count > 0 ? `Importazione completata! (${count} genogrammi)` : "Nessun genogramma valido nel file");
            } catch (err) { alert("Errore file"); }
        };
        reader.readAsText(file);
        e.target.value = ''; // permette di reimportare lo stesso file
    };
    const handleExportBackup = () => downloadJsonFile(genograms, 'backup_genopro.json');

    // Esporta un singolo genogramma come file JSON (condivisibile con colleghi)
    const exportSingleGenogram = (g: GenogramMeta) => {
        const full = readFullGenogram(g);
        downloadJsonFile(full, `${(full.title || 'genogramma').replace(/[^\w\s-]/g, '')}.json`);
    };

    // Duplica un genogramma (es. snapshot per confronto tra sedute)
    const duplicateGenogram = (g: GenogramMeta) => {
        const full = readFullGenogram(g);
        const copy: GenogramMeta = { ...full, id: generateId(), title: `${full.title} (copia)`, lastModified: Date.now() };
        persistImportedGenograms([copy]);
    };

    // Relazioni che si possono reinstradare con punti intermedi: tutte tranne
    // coppia, figli e gemelli, che hanno un tracciato convenzionale.
    const isReroutable = isFreeRelation;

    // Estremi di una relazione come si disegnano: centri delle persone,
    // perimetro dei gruppi (ancore comprese), barra di coppia per i figli.
    // Usata dal disegno delle linee e dalle maniglie dei punti intermedi.
    const endpointsOf = (e: RelationEdge) => {
        // una relazione verso un gruppo nascosto non ha più dove appoggiarsi
        if (groups.some(g => g.hidden && (g.id === e.fromId || g.id === e.toId))) return null;
        let start = getEntityCenter(e.fromId, nodes, groups);
        let end = getEntityCenter(e.toId, nodes, groups);
        if (!start || !end) return null;

        // con punti intermedi l'estremo su un gruppo guarda il punto
        // intermedio più vicino, non l'altro estremo lontano
        const wps = e.waypoints && e.waypoints.length ? e.waypoints : null;
        const refForEnd = wps ? wps[wps.length - 1] : null;
        const refForStart = wps ? wps[0] : null;

        // 2. Intersezione TARGET
        const tGroup = groups.find(g => g.id === e.toId);
        if (tGroup) {
            const geom = getGroupGeometry(tGroup, nodes);
            if (geom) {
                if (e.toAnchor !== undefined) {
                    // Usa Math Bezier preciso con i punti di controllo
                    end = getPointOnOrganicPerimeter(geom.controlPoints, e.toAnchor);
                } else {
                    // Auto (Closest Point su perimetro approssimato va bene per l'auto)
                    end = getClosestPointOnPolygon(geom.expandedPoints, refForEnd || start);
                }
            }
        }

        // 3. Intersezione SOURCE
        const sGroup = groups.find(g => g.id === e.fromId);
        if (sGroup) {
            const geom = getGroupGeometry(sGroup, nodes);
            if (geom) {
                if (e.fromAnchor !== undefined) {
                    start = getPointOnOrganicPerimeter(geom.controlPoints, e.fromAnchor);
                } else {
                    start = getClosestPointOnPolygon(geom.expandedPoints, refForStart || end);
                }
            }
        }

        // ... Logica Nodi (child/marriage) rimane invariata ...
        const fNode = nodes.find(n => n.id === e.fromId);
        const tNode = nodes.find(n => n.id === e.toId);
        const isTwin = e.type.startsWith('twin');
        if ((e.type.startsWith('child') || isTwin) && fNode && tNode) {
            const marriage = findMarriageEdge(e.fromId, edges);
            if (marriage) {
                const p1 = nodes.find(n => n.id === marriage.fromId); const p2 = nodes.find(n => n.id === marriage.toId);
                if (p1 && p2) start = { x: (p1.x + p2.x + NODE_WIDTH) / 2, y: Math.max(p1.y, p2.y) + MARRIAGE_BAR_Y };
            } else start = { x: fNode.x + NODE_WIDTH / 2, y: fNode.y + NODE_HEIGHT };
        }

        return { start, end, tNode };
    };

    // --- CONNETTORI FIGLIO DOPPI ---
    // Un figlio di una coppia ha DUE archi genitore-figlio, uno per genitore,
    // ma entrambi partono dalla barra di coppia e arrivano allo stesso punto:
    // disegnarli tutti e due vuol dire sovrapporre due tratti identici. Finché
    // sono dello stesso tipo non si nota; se uno è biologico e l'altro è
    // un'adozione — cioè appena si cambia il tipo da un lato solo — la linea
    // continua copre quella punteggiata e il simbolo dell'adozione sparisce.
    // Se ne disegna uno solo, scegliendo il tipo che porta informazione
    // ('child-bio' è il valore di partenza, qualunque altro vince), e il
    // click seleziona tutto il gruppo: per chi guarda quella è UNA relazione,
    // e cambiarne il tipo o cancellarla deve agire su entrambi gli archi.
    const childConnectors = useMemo(() => {
        const byKey = new Map<string, string[]>();
        const nodeIds = new Set(nodes.map(n => n.id));
        edges.forEach(e => {
            if (!e.type.startsWith('child')) return;
            if (!nodeIds.has(e.fromId) || !nodeIds.has(e.toId)) return;
            const m = findMarriageEdge(e.fromId, edges);
            const key = `${m ? 'm:' + m.id : 'p:' + e.fromId}|${e.toId}`;
            byKey.set(key, [...(byKey.get(key) || []), e.id]);
        });
        const group = new Map<string, string[]>();   // id rappresentante → archi del gruppo
        const hidden = new Set<string>();
        byKey.forEach(ids => {
            if (ids.length < 2) return;
            const rep = ids.find(id => edges.find(e => e.id === id)?.type !== 'child-bio') || ids[0];
            group.set(rep, ids);
            ids.forEach(id => { if (id !== rep) hidden.add(id); });
        });
        return { group, hidden };
    }, [edges, nodes]);

    // Tutti gli archi che il click su una relazione deve selezionare: da soli,
    // o insieme al gemello nascosto quando è un connettore di figlio doppio.
    const edgeGroupOf = (id: string) => childConnectors.group.get(id) || [id];

    const selectedNode = selectedNodeIds.length === 1 ? nodes.find(n => n.id === selectedNodeIds[0]) : null;
    const selectedEdge = edges.find(e => e.id === selectedEdgeIds[0]);
    const selectedGroup = groups.find(g => g.id === selectedGroupIds[0]);

    // Il popover si chiude con un clic fuori (il pulsante che lo apre è escluso, lo gestisce da sé) o con Esc
    useEffect(() => {
        if (!showCircPanel) return;
        const fuori = (e: PointerEvent) => {
            const t = e.target as Node;
            if (circPanelRef.current?.contains(t) || circBtnRef.current?.contains(t)) return;
            setShowCircPanel(false);
        };
        const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowCircPanel(false); };
        document.addEventListener('pointerdown', fuori);
        document.addEventListener('keydown', esc);
        return () => { document.removeEventListener('pointerdown', fuori); document.removeEventListener('keydown', esc); };
    }, [showCircPanel]);

    // I colori del tema per il circonflesso: la stessa terna serve a icona sul disegno, grafico e elenco
    const circColori: CircumplexColori = {
        testo: currentTheme.colors.text, tenue: currentTheme.colors.textMuted, bordo: currentTheme.colors.border,
        sfondo: currentTheme.colors.bgMain, accento: currentTheme.colors.accent,
    };
    // Un solo punto di scrittura per grafico e cursori, così non possono divergere
    const setCircumplex = (id: string, patch: Partial<CircumplexValues> & { date?: string }) =>
        updateGroups(groups.map(g => g.id === id ? { ...g, circumplex: { ...(g.circumplex ?? VALORI_INIZIALI), ...patch } } : g));

    // Esportazione dei diagrammi circonflessi. Con "Nomi anonimi" le etichette (testo libero, possono
    // contenere un cognome) non finiscono né nel nome del file né nell'immagine: "Gruppo N" per ordine.
    // Si includono anche i gruppi nascosti: nascondere alleggerisce solo il canvas, la valutazione esiste.
    const esportaCircumplex = async (id: string | null, formato: 'png' | 'svg') => {
        const tutti = groups.filter(g => g.type === 'circumplex');
        const opts = { fontFamily: fontTestoCanvas(), anonimo: exportAnonimo };
        let svg: string, base: string;
        if (id) {
            const i = tutti.findIndex(g => g.id === id);
            if (i < 0) return;
            svg = svgCircumplexSingolo(tutti[i], circColori, { ...opts, indice: i + 1 });
            base = nomeFileCircumplex(tutti[i].label, i + 1, exportAnonimo);
        } else {
            if (!tutti.length) return;
            svg = svgCircumplexTutti(tutti, circColori, opts);
            base = 'circonflesso-tutti';
        }
        try {
            if (formato === 'svg') await scaricaSvg(svg, `${base}.svg`, svgRef.current);
            else await scaricaPng(svg, `${base}.png`, exportScale, svgRef.current);
        } catch (err) { console.error('Esportazione circonflesso fallita', err); }
    };

    // --- INTERAZIONI CANVAS + SHORTCUT (Fase 5) — vedi hooks/ ---
    const { getEventCoords, handleSelectionDrag, handleCanvasDown, handleNoteDown, handleNodeDown, handleEdgeClick, handleGroupDown, handleHandleDown, handleTransformStart, handleEdgeAction } = useCanvasInteraction({ containerRef, contextMenu, cursorRef, dragRef, edges, edgesRef, editingGroupId, getGraphCoordinates, groupsRef, isPanMode, isZoomingRef, longPressTimerRef, nodes, nodesRef, pushState, selectedNodeIds, selectedNoteIds, selectionMode, setContextMenu, setDragState, setEdges, setEditingGroupId, setGroups, setNodes, setQuickMenu, setSelectedEdgeIds, setSelectedGroupIds, setSelectedNodeIds, setSelectedNoteIds, setStickyNotes, snapToGrid, stickyNotes, stickyNotesRef, updateAll, updateGroups });
    useKeyboardShortcuts({ nominaProssima, addChildToSelection, addNodeAtPos, addParentsToSelection, addSpouseToSelection, addStickyNoteAtCursor, alignNodes, duplicateSelectedNodes, edgesRef, fitView, getCursorGraphPos, groupsRef, handleRedo, handleSave, handleUndo, history, historyIndex, nodesRef, selectedEdgeIds, selectedGroupIds, selectedNodeIds, selectedNoteIds, setIsPanMode, setQuickMenu, setSelectedEdgeIds, setSelectedGroupIds, setSelectedNodeIds, setSelectedNoteIds, setSnapToGrid, stickyNotesRef, updateAll, updateNodes, zoom });

    if (view === 'dashboard') {
        return (
            <div
                className={`h-screen flex flex-col transition-colors duration-300 ${currentTheme.stile ? 'tema-' + currentTheme.stile : ''}`}
                // APPLICHIAMO LE VARIABILI CSS ANCHE QUI
                style={{
                    ...varsTema(currentTheme),
                    backgroundColor: currentTheme.colors.bgMain,
                    color: currentTheme.colors.text,
                    '--theme-bg-main': currentTheme.colors.bgMain,
                    '--theme-bg-panel': currentTheme.colors.bgPanel,
                    '--theme-border': currentTheme.colors.border,
                    '--theme-text': currentTheme.colors.text,
                    '--theme-text-muted': currentTheme.colors.textMuted,
                    '--theme-accent': currentTheme.colors.accent,
                } as React.CSSProperties}
            >
                {ponteUI}
                {/* STILI UTILITY (Necessari anche qui) */}
                <style>{`
                .theme-panel { background-color: var(--theme-bg-panel); border-color: var(--theme-border); color: var(--theme-text); }
                .theme-border { border-color: var(--theme-border); }
                .theme-text { color: var(--theme-text); }
                .theme-text-muted { color: var(--theme-text-muted); }
                .theme-hover:hover { background-color: rgba(127,127,127, 0.1); }
              `}</style>

                {showHelp && <InstructionsModal onClose={() => setShowHelp(false)} firebaseConfig={firebaseConfig} />}

                {showSettings && <SettingsModal onClose={() => setShowSettings(false)} onExport={handleExportBackup} onImport={handleImport} setCustomUser={setCustomUser} customUser={customUser} setFirebaseConfig={setFirebaseConfig} firebaseConfig={firebaseConfig} />}

                <div className="flex h-full relative">
                    {/* Backdrop del drawer (solo mobile) */}
                    {showMobileSidebar && (
                        <div className="fixed inset-0 bg-black/40 z-30 md:hidden" onClick={() => setShowMobileSidebar(false)} />
                    )}
                    {/* --- Sidebar Filters ---
                        Era `w-64` fissa senza breakpoint: a 390px mangiava 240px dei 390
                        e i controlli di ordinamento finivano tagliati fuori dal viewport,
                        irraggiungibili. Sotto md diventa un drawer richiamabile. */}
                    <div className={`${showMobileSidebar ? 'flex fixed inset-y-0 left-0 z-40 shadow-2xl' : 'hidden'} md:flex md:static md:z-auto md:shadow-none w-64 shrink-0 border-r p-4 flex-col gap-4 theme-panel theme-border gp-lato`}>
                        <div className="gp-marchio flex items-center gap-2 font-bold text-xl mb-2" style={{ color: 'var(--theme-accent)' }}><Activity /> <span>GenoPro</span></div>
                        <button onClick={handleNewGenogram} className="gp-nuovo text-white px-4 py-2 rounded flex items-center justify-center gap-2 font-medium transition-colors shadow-sm hover:opacity-90" style={{ backgroundColor: 'var(--theme-accent)' }}><Plus size={18} /> Nuovo</button>

                        <div className="space-y-1">
                            <h3 className="gp-eti text-xs font-bold uppercase opacity-50 mb-2 mt-4 px-2 theme-text">Categorie</h3>
                            <button onClick={() => setFilterCategory('ALL')} className={`gp-categoria w-full flex items-center justify-between px-3 py-2 rounded text-sm transition-colors ${filterCategory === 'ALL' ? 'attiva theme-border border bg-black/5 dark:bg-white/5 font-bold' : 'theme-hover'}`} style={filterCategory === 'ALL' ? { color: 'var(--theme-accent)' } : {}}>
                                <span className="flex items-center gap-2"><LayoutGrid size={16} /> Tutti</span>
                                <span className="opacity-50 px-1.5 py-0.5 rounded text-[10px] border theme-border">{genograms.length}</span>
                            </button>
                            {categories.map(cat => {
                                const Icon = ICON_MAP[cat.iconKey] || Tag;
                                const count = genograms.filter(g => g.category === cat.id).length;
                                const isActive = filterCategory === cat.id;
                                return (
                                    <button key={cat.id} onClick={() => setFilterCategory(cat.id)} className={`gp-categoria group w-full flex items-center justify-between px-3 py-2 rounded text-sm transition-colors ${isActive ? 'attiva theme-border border bg-black/5 dark:bg-white/5 font-bold' : 'theme-hover'}`}>
                                        {/* Il colore-categoria resta sull'ICONA: sull'etichetta 7 voci su 8
                                            scendevano sotto il contrasto AA (fino a 2.15:1). La semantica
                                            cromatica e' conservata, il testo torna leggibile. */}
                                        <span className="flex items-center gap-2 theme-text">
                                            <Icon size={16} color={cat.color} /> {cat.label}
                                        </span>
                                        <span className="flex items-center gap-1">
                                            {cat.custom && <span role="button" tabIndex={0} aria-label={'Modifica la categoria ' + cat.label} title="Modifica la categoria"
                                                onClick={(e) => { e.stopPropagation(); setModaleCategoria({ cat }); }}
                                                onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); setModaleCategoria({ cat }); } }}
                                                className="opacity-0 group-hover:opacity-60 hover:!opacity-100 focus:opacity-100 p-0.5 rounded"><Edit3 size={12} /></span>}
                                            {count > 0 && <span className="opacity-70 px-1.5 py-0.5 rounded text-[10px] border theme-border">{count}</span>}
                                        </span>
                                    </button>
                                );
                            })}
                            <button onClick={() => setModaleCategoria({ cat: null })} className="gp-categoria w-full flex items-center gap-2 px-3 py-2 rounded text-sm theme-hover theme-text-muted">
                                <Plus size={16} /> Nuova categoria
                            </button>
                        </div>

                        <div className="mt-auto border-t theme-border pt-4 space-y-2">
                            <ThemeSelector currentThemeId={themeId} onChange={setThemeId} placement="top" />
                            {/* AGGIUNGI QUI SOTTO */}
                            <button onClick={() => setShowHelp(true)} className="w-full flex items-center gap-2 px-3 py-2 rounded text-sm theme-hover transition-colors theme-text">
                                <HelpCircle size={16} /> Istruzioni
                            </button>
                            {/* FINE AGGIUNTA */}
                            <button onClick={() => setShowSettings(true)} className="w-full flex items-center gap-2 px-3 py-2 rounded text-sm theme-hover transition-colors theme-text">
                                <Settings size={16} /> Impostazioni
                            </button>
                        </div>
                    </div>

                    {/* --- Main Content --- */}
                    <div className="flex-1 flex flex-col overflow-hidden" style={{ backgroundColor: currentTheme.colors.bgMain }}>
                        {/* Top Bar Dashboard */}
                        <div className="gp-barra min-h-16 border-b flex flex-wrap items-center justify-between gap-2 px-3 md:px-8 py-2 theme-panel theme-border">
                            <button onClick={() => setShowMobileSidebar(true)} title="Filtri e categorie" aria-label="Filtri e categorie"
                                className="md:hidden p-2 rounded-lg theme-hover shrink-0"><Menu size={18} className="theme-text" /></button>
                            {/* L'azione principale resta nell'header su mobile: dentro il drawer
                                sarebbe stata a due tap e nascosta. */}
                            <button onClick={handleNewGenogram} title="Nuovo genogramma" aria-label="Nuovo genogramma"
                                className="gp-nuovo md:hidden mr-auto text-white px-3 py-2 rounded-lg flex items-center gap-1.5 text-sm font-medium shrink-0 shadow-sm"
                                style={{ backgroundColor: 'var(--theme-accent)' }}><Plus size={16} /> Nuovo</button>
                            {/* su telefono la ricerca va su una riga sua, a tutta larghezza: prima
                                andava a capo a metà lasciando sola l'icona dello schermo intero */}
                            <div className="flex items-center gap-2 md:gap-4 flex-1 basis-full order-last md:basis-auto md:order-none min-w-[200px] max-w-2xl">
                                <div className="relative flex-1 min-w-0">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 opacity-50" size={18} />
                                    <input
                                        className="gp-cerca w-full pl-10 pr-4 py-2 rounded-lg border theme-border bg-transparent focus:outline-none focus:ring-2 focus:ring-blue-500 theme-text placeholder-opacity-50 placeholder-current"
                                        placeholder="Cerca genogramma..."
                                        value={searchTerm}
                                        onChange={e => setSearchTerm(e.target.value)}
                                    />
                                </div>
                                <div className="flex items-center gap-1 md:gap-2 border-l pl-2 md:pl-4 theme-border shrink-0">
                                    <span className="gp-eti hidden lg:inline text-xs uppercase font-bold opacity-70 theme-text">Ordina</span>
                                    <button onClick={() => setSortBy('date_desc')} className={`p-1.5 rounded ${sortBy === 'date_desc' ? 'bg-black/10 dark:bg-white/10 text-[var(--theme-accent)]' : 'theme-hover'}`} title="Più Recenti"><SortAsc className="rotate-180" size={18} /></button>
                                    <button onClick={() => setSortBy('date_asc')} className={`p-1.5 rounded ${sortBy === 'date_asc' ? 'bg-black/10 dark:bg-white/10 text-[var(--theme-accent)]' : 'theme-hover'}`} title="Più Vecchi"><SortAsc size={18} /></button>
                                    <button onClick={() => setSortBy('name_asc')} className={`p-1.5 rounded ${sortBy === 'name_asc' ? 'bg-black/10 dark:bg-white/10 text-[var(--theme-accent)]' : 'theme-hover'}`} title="Alfabetico"><Filter size={18} /></button>
                                </div>
                            </div>
                            <button onClick={toggleFullscreen} className="p-2 rounded-lg theme-hover transition-colors" title={isFullscreen ? "Esci da Schermo Intero" : "Schermo Intero"}>
                                {isFullscreen ? <Minimize size={18} className="theme-text" /> : <Maximize size={18} className="theme-text" />}
                            </button>
                        </div>

                        {/* Grid */}
                        <div className="flex-1 overflow-y-auto p-8">
                            <div className="gp-griglia grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                                {filteredGenograms.map((g, gi) => {
                                    const catDef = categories.find(c => c.id === g.category) || categories[categories.length - 1];
                                    const Icon = ICON_MAP[catDef.iconKey] || Tag;
                                    return (
                                        <div key={g.id} onClick={() => apriNellEditor(g)} role="button" tabIndex={0} aria-label={`Apri ${g.title}`} onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); apriNellEditor(g); } }} className="gp-scheda group relative theme-panel rounded-xl shadow-sm hover:shadow-md transition-all border theme-border cursor-pointer overflow-hidden flex flex-col h-48">
                                            <div className="gp-fascia absolute top-0 left-0 w-1.5 h-full" style={{ backgroundColor: catDef.color }} />
                                            <span className="gp-num" aria-hidden="true">{String(gi + 1).padStart(2, '0')}</span>
                                            <div className="p-5 flex-1 flex flex-col">
                                                <div className="flex justify-between items-start mb-2">
                                                    <div className="gp-scheda-cat flex items-center gap-2 text-xs font-bold uppercase tracking-wider" style={{ color: catDef.color, ['--cat' as any]: catDef.color }}>
                                                        <Icon size={12} /> {catDef.label}
                                                    </div>
                                                    {/* azioni al passaggio del mouse; dove il mouse non c'è (telefono,
                                                        tablet, APK) restano sempre visibili, e con la tastiera
                                                        compaiono quando la scheda ha il focus */}
                                                    <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity">
                                                        {pontePossibile() && <button aria-label={`Invia «${g.title}» a PsyDiary`} title="Invia a PsyDiary" onClick={(e) => { e.stopPropagation(); inviaPsy(readFullGenogram(g)); }} className="text-gray-400 hover:text-blue-500"><Send size={16} /></button>}
                                                        <button aria-label="Esporta file" title="Esporta file" onClick={(e) => { e.stopPropagation(); exportSingleGenogram(g); }} className="text-gray-400 hover:text-blue-500"><Download size={16} /></button>
                                                        <button aria-label="Duplica" title="Duplica" onClick={(e) => { e.stopPropagation(); duplicateGenogram(g); }} className="text-gray-400 hover:text-green-600"><Copy size={16} /></button>
                                                        <button aria-label="Elimina" title="Elimina" onClick={(e) => {
                                                            e.stopPropagation();
                                                            if (confirm("Eliminare definitivamente \"" + g.title + "\" (" + (g.data?.nodes?.length || 0) + " persone)? L'operazione non e' annullabile.")) {
                                                                if (db) deleteDoc(doc(db, 'artifacts', appId, 'users', customUser || user?.uid || 'anon', 'genograms', g.id));
                                                                removeLocalGenogram(g.id);
                                                                setGenograms(prev => prev.filter(x => x.id !== g.id));
                                                            }
                                                        }} className="text-gray-400 hover:text-red-500"><Trash2 size={16} /></button>
                                                    </div>
                                                </div>
                                                <h3 className="gp-scheda-titolo text-lg font-bold mb-1 line-clamp-2 theme-text">{g.title}</h3>
                                                <div className="gp-scheda-piede mt-auto pt-4 flex items-center justify-between text-xs opacity-60 border-t theme-border">
                                                    <span>{new Date(g.lastModified).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                                                    <span className="flex items-center gap-1"><Users size={12} /> {g.data?.nodes?.length || 0}</span>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}

                                {/* Empty State */}
                                {filteredGenograms.length === 0 && (
                                    /* Due stati diversi: la ricerca senza risultati non e' il primo
                                       avvio. Prima entrambi mostravano una lente e "Nessun genogramma
                                       trovato", senza alcuna indicazione su cosa fare. */
                                    <div className="col-span-full flex flex-col items-center justify-center py-16 px-6 text-center">
                                        {searchTerm || filterCategory !== 'ALL' ? (
                                            <>
                                                <Search size={40} className="mb-3 opacity-30" />
                                                <p className="font-medium theme-text">Nessun genogramma corrisponde ai filtri</p>
                                                <p className="text-sm mt-1 mb-4" style={{ color: currentTheme.colors.textMuted }}>
                                                    {searchTerm ? `Nessun risultato per "${searchTerm}".` : 'Questa categoria e\' ancora vuota.'}
                                                </p>
                                                <button onClick={() => { setSearchTerm(''); setFilterCategory('ALL'); }}
                                                    className="text-sm px-3 py-1.5 rounded-lg border theme-border theme-hover theme-text">Azzera i filtri</button>
                                            </>
                                        ) : (
                                            <>
                                                <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ backgroundColor: currentTheme.colors.accent + '1A' }}>
                                                    <Activity size={32} style={{ color: currentTheme.colors.accent }} />
                                                </div>
                                                <h3 className="font-bold text-lg theme-text">Crea il tuo primo genogramma</h3>
                                                <p className="text-sm mt-1 mb-5 max-w-md" style={{ color: currentTheme.colors.textMuted }}>
                                                    Parti da una tela vuota: aggiungi le persone con i tasti <b>M</b> e <b>F</b>,
                                                    trascina le maniglie per collegarle e usa il layout automatico per disporre le generazioni.
                                                </p>
                                                <button onClick={handleNewGenogram}
                                                    className="text-white px-4 py-2.5 rounded-lg font-medium shadow-sm hover:opacity-90 flex items-center gap-2"
                                                    style={{ backgroundColor: currentTheme.colors.accent }}>
                                                    <Plus size={18} /> Nuovo genogramma
                                                </button>
                                            </>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    }
    // ... prima del return di GenogramApp ...


    return (
        <div
            className={`h-screen flex flex-col overflow-hidden transition-colors duration-300 relative ${currentTheme.stile ? 'tema-' + currentTheme.stile : ''}`}
            style={{
                ...varsTema(currentTheme),
                backgroundColor: currentTheme.colors.bgMain,
                color: currentTheme.colors.text,
                '--theme-bg-main': currentTheme.colors.bgMain,
                '--theme-bg-panel': currentTheme.colors.bgPanel,
                '--theme-border': currentTheme.colors.border,
                '--theme-text': currentTheme.colors.text,
                '--theme-text-muted': currentTheme.colors.textMuted,
                '--theme-accent': currentTheme.colors.accent,
                touchAction: 'none'
            } as React.CSSProperties}
        >
            {ponteUI}
            <style>{`
         .no-scrollbar::-webkit-scrollbar { display: none; }
         .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
         
         /* Classi di utilità per i temi */
         .theme-panel { background-color: var(--theme-bg-panel); border-color: var(--theme-border); color: var(--theme-text); }
         .theme-border { border-color: var(--theme-border); }
         .theme-text { color: var(--theme-text); }
         .theme-text-muted { color: var(--theme-text-muted); }
         .theme-hover:hover { background-color: rgba(128,128,128, 0.1); }
       `}</style>

            {showDesigner && <StyleDesignerModal onClose={() => setShowDesigner(false)} onSave={(p) => setCustomPresets(prev => [...prev, p])} />}
            {showReport && <ReportModal onClose={() => setShowReport(false)} nodes={nodes} edges={edges} groups={groups} />}
            {showImageImport && <ImageImportModal onClose={() => setShowImageImport(false)} onImport={importFromImage} />}
            {showMinuchin && <MinuchinManager maps={structuralMaps} nodes={nodes} edges={edges} groups={groups} selectedNodeIds={selectedNodeIds} darkMode={darkMode} theme={currentTheme} onChange={setStructuralMaps} onClose={() => setShowMinuchin(false)} onCreatePerson={addPersonFromMap} overlayMapId={overlayMapId} onOverlayChange={setOverlayMapId} />}
            {/* --- INCOLLA QUI IL BLOCCO SPOSTATO --- */}
            {showReportConfig && (
                <ReportConfigModal
                    onClose={() => setShowReportConfig(false)}
                    onConfirm={(opts) => {
                        setShowReportConfig(false);
                        executePrintPDF(opts);
                    }}
                />
            )}
            {/* -------------------------------------- */}
            {quickMenu && <QuickRelMenu x={quickMenu.x} y={quickMenu.y} mode={quickMenu.mode} darkMode={darkMode} customPresets={customPresets} onClose={() => setQuickMenu(null)} onSelect={(t) => { updateEdges(prev => prev.map(e => e.id === quickMenu.edgeId ? { ...e, type: t } : e)); setQuickMenu(null); }} />}
            {showCategoryMenu && <div className="fixed inset-0 z-40" onClick={() => setShowCategoryMenu(false)} />}

            {/* --- HEADER --- */}
            <div className="h-14 border-b flex items-center px-2 md:px-4 justify-between shrink-0 gap-2 relative z-[60] overflow-visible theme-panel border-b theme-border">

                {/* SINISTRA: Titolo e Categorie (Fissi) */}
                <div className="flex gap-2 md:gap-3 items-center shrink-0">
                    <button onClick={() => setView('dashboard')} title="Torna ai genogrammi" aria-label="Torna ai genogrammi" className="p-2 theme-hover rounded"><LayoutGrid size={20} /></button>
                    <div className="flex flex-col ml-1">
                        <input value={metaTitle} onChange={e => setMetaTitle(e.target.value)} className="bg-transparent font-bold text-sm w-24 md:w-40 outline-none theme-text truncate" placeholder="Titolo" />
                        <div className="relative">
                            <button onClick={() => setShowCategoryMenu(!showCategoryMenu)} className="flex items-center gap-1 text-[10px] uppercase font-bold theme-text-muted hover:text-[var(--theme-accent)]">
                                {categories.find(c => c.id === metaCategory)?.label || 'Altro'} <ChevronDown size={10} />
                            </button>
                            {showCategoryMenu && (
                                <div className="absolute top-full left-0 mt-1 shadow-lg rounded-lg p-1 w-40 z-50 theme-panel border theme-border">
                                    {categories.map(c => (
                                        <button key={c.id} onClick={() => { setMetaCategory(c.id); setShowCategoryMenu(false); }} className={`w-full text-left px-2 py-1.5 text-xs rounded theme-hover flex items-center gap-2`}>
                                            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: c.color }} /> {c.label}
                                        </button>
                                    ))}
                                    <button onClick={() => { setShowCategoryMenu(false); setModaleCategoria({ cat: null, assegna: true }); }} className="w-full text-left px-2 py-1.5 text-xs rounded theme-hover flex items-center gap-2 border-t theme-border mt-1 pt-2">
                                        <Plus size={10} /> Nuova categoria…
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                    <div className="h-6 w-px bg-gray-300 opacity-30 mx-1 hidden md:block" />
                </div>

                {/* CENTRO: Toolbar (Scrollabile e Comprimibile) */}
                {/* 'flex-1 min-w-0' forza questo div a restringersi invece di spingere fuori gli altri */}

                {/* DESTRA: Sync, Undo, Theme, Export (Fissi) */}
                <div className="flex gap-2 items-center shrink-0">
                    {/* Sync Status - Nascosto su mobile stretto */}
                    <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-full border shadow-sm mr-2 theme-border theme-panel" title="Stato Sync">
                        {syncStatus === 'synced' && <Cloud className="text-green-500" size={16} />}
                        {syncStatus === 'syncing' && <RefreshCw className="text-orange-500 animate-spin" size={16} />}
                        {syncStatus === 'error' && <CloudOff className="text-red-500" size={16} />}
                        {syncStatus === 'offline' && <CloudOff className="opacity-50" size={16} />}
                        <span className={`text-[10px] font-bold uppercase ${syncStatus === 'synced' ? 'text-green-600' : 'opacity-50'}`}>
                            {saveHint ? 'SALVATO' : syncStatus === 'synced' ? 'SYNC' : syncStatus === 'syncing' ? 'SAVING' : 'OFFLINE'}
                        </span>
                    </div>

                    <button onClick={handleUndo} disabled={historyIndex <= 0} className={`p-1.5 rounded ${historyIndex <= 0 ? 'opacity-30' : 'theme-hover'}`} aria-label="Annulla" title="Annulla"><RotateCcw size={18} /></button>
                    <button onClick={handleRedo} disabled={historyIndex >= history.length - 1} className={`p-1.5 rounded ${historyIndex >= history.length - 1 ? 'opacity-30' : 'theme-hover'}`} title="Ripristina"><RotateCw size={18} /></button>

                    <div className="h-6 w-px bg-gray-300 opacity-30 mx-1 hidden md:block" />

                    <button onClick={centerView} className="p-1.5 theme-hover rounded hidden md:block" aria-label="Ricentra" title="Ricentra"><Target size={18} /></button>
                    <button onClick={fitView} className="p-1.5 theme-hover rounded" aria-label="Adatta contenuto (Ctrl+0)" title="Adatta contenuto (Ctrl+0)"><Scan size={18} /></button>
                    <button onClick={() => setZoom(z => Math.max(0.2, z - 0.1))} title="Riduci zoom" aria-label="Riduci zoom" className="p-1.5 theme-hover rounded hidden sm:block"><ZoomOut size={18} /></button>
                    <span className="text-xs w-8 text-center hidden md:block">{Math.round(zoom * 100)}%</span>
                    <button onClick={() => setZoom(z => Math.min(3, z + 0.1))} title="Aumenta zoom" aria-label="Aumenta zoom" className="p-1.5 theme-hover rounded hidden sm:block"><ZoomIn size={18} /></button>

                    <div className="h-6 w-px bg-gray-300 opacity-30 mx-1" />

                    {/* TASTO TEMA DROPDOWN (Compatto per Header) */}
                    <div className="w-10 md:w-32">
                        {/* Su mobile mostra solo icona o versione ridotta, su desktop menu completo */}
                        <div className="hidden md:block">
                            <ThemeSelector currentThemeId={themeId} onChange={setThemeId} placement="bottom" />
                        </div>
                        <div className="md:hidden">
                            <button
                                onClick={() => {
                                    const idx = PRESET_THEMES.findIndex(t => t.id === themeId);
                                    const next = PRESET_THEMES[(idx + 1) % PRESET_THEMES.length];
                                    setThemeId(next.id);
                                }}
                                className="p-1.5 theme-hover rounded"
                                title={currentTheme.type === 'dark' ? 'Passa al tema chiaro' : 'Passa al tema scuro'}
                                aria-label={currentTheme.type === 'dark' ? 'Passa al tema chiaro' : 'Passa al tema scuro'}
                            >
                                {currentTheme.type === 'dark' ? <Moon size={18} /> : <Sun size={18} />}
                            </button>
                        </div>
                    </div>

                    <button onClick={() => setShowReport(true)} className="p-1.5 theme-hover rounded hidden sm:block" style={{ color: 'var(--theme-accent)' }} title="Report"><FileText size={20} /></button>

                    <div className="relative group z-50">
                        <button className="p-1.5 theme-hover rounded font-bold" style={{ color: 'var(--theme-accent)' }} aria-label="Esporta" title="Esporta"><Download size={20} /></button>
                        <div className="absolute right-0 top-full theme-panel border theme-border shadow-lg rounded p-3 hidden group-hover:block w-64 z-[70]">
                            <div className="mb-3 pb-3 border-b theme-border">
                                <div className="text-[10px] uppercase font-bold opacity-50 mb-2">Qualità Immagine</div>
                                <div className="flex bg-black/5 dark:bg-white/5 rounded p-1 gap-1 items-center">
                                    {[1, 2, 4, 6].map(s => (<button key={s} onClick={(e) => { e.stopPropagation(); setExportScale(s); }} className={`flex-1 text-[10px] py-1.5 rounded transition-all font-medium ${exportScale === s ? 'theme-panel shadow text-[var(--theme-accent)]' : 'opacity-50'}`}>{s}x</button>))}
                                    <div className="w-px h-4 bg-gray-300 opacity-30 mx-0.5"></div>
                                    <div className="relative group/input"><input type="number" min="1" max="12" value={exportScale} onClick={(e) => e.stopPropagation()} onChange={(e) => { const val = parseInt(e.target.value); if (!isNaN(val)) setExportScale(Math.max(1, Math.min(12, val))); }} className="w-10 text-[10px] py-1 rounded border-none bg-transparent text-center outline-none font-bold text-[var(--theme-accent)]" placeholder="#" /></div>
                                </div>
                            </div>

                            <div className="mb-3 pb-3 border-b theme-border">
                                <div className="text-[10px] uppercase font-bold opacity-50 mb-2">Privacy</div>
                                <label className="flex items-center gap-2 text-xs cursor-pointer">
                                    <input type="checkbox" checked={exportAnonimo} onChange={e => impostaAnonimo(e.target.checked)} />
                                    Nomi anonimi (iniziali)
                                </label>
                                <div className="text-[10px] opacity-60 mt-1">Solo nei file esportati: il genogramma non cambia.</div>
                                {exportAnonimo && restaVisibile.length > 0 && (
                                    <div className="text-[10px] mt-1 text-amber-600">Restano visibili: {restaVisibile.join(', ')}</div>
                                )}
                            </div>

                            <div className="text-[10px] uppercase font-bold opacity-50 mb-1 px-2">Immagini</div>
                            <button onClick={() => downloadImage('png')} className="block w-full text-left p-2 theme-hover text-xs rounded flex items-center gap-2"><ImageIcon size={14} /> Scarica PNG</button>
                            <button onClick={() => downloadImage('jpeg')} className="block w-full text-left p-2 theme-hover text-xs rounded flex items-center gap-2"><FileImage size={14} /> Scarica JPEG</button>
                            <button onClick={downloadSVG} className="block w-full text-left p-2 theme-hover text-xs rounded flex items-center gap-2"><Shapes size={14} /> Scarica SVG (Vettoriale)</button>

                            <div className="h-px bg-gray-200 dark:bg-gray-600 my-2 opacity-30" />

                            {pontePossibile() && <>
                                <button onClick={() => inviaPsy(genogrammaCorrente())} className="block w-full text-left p-2 theme-hover text-xs rounded flex items-center gap-2 font-semibold"><Send size={14} /> Invia a PsyDiary</button>
                                <div className="h-px bg-gray-200 dark:bg-gray-600 my-2 opacity-30" />
                            </>}
                            <div className="text-[10px] uppercase font-bold opacity-50 mb-1 px-2">Documenti</div>
                            <button onClick={printVectorPDF} className="block w-full text-left p-2 theme-hover text-xs rounded flex items-center gap-2"><FileText size={14} /> PDF Vettoriale (Solo Grafico)</button>
                            <button onClick={() => setShowReportConfig(true)} className="block w-full text-left p-2 theme-hover text-xs rounded flex items-center gap-2"><FileText size={14} /> Report Clinico (Completo)</button>
                        </div>
                    </div>
                </div>
            </div>

            {/* --- BARRA STRUMENTI (riga propria a piena larghezza) ---
                Prima viveva dentro l'header tra due blocchi `shrink-0`: sotto i
                1024px il contenitore `flex-1 min-w-0` veniva schiacciato a 0px e
                TUTTI gli strumenti diventavano inaccessibili (nessuna persona
                creabile su mobile). Su una riga propria ha sempre la larghezza
                piena; la sfumatura a destra compare solo se il contenuto trabocca. */}
            <div className="shrink-0 border-b theme-border theme-panel relative">
                <div ref={toolbarRef} className="toolbar-strip flex items-center gap-1 overflow-x-auto no-scrollbar px-2 py-1.5">
                        <button onClick={() => addNodeAtCenter('M')} title="Nuovo Maschio (M)" className="p-1.5 theme-hover rounded shrink-0"><Square style={{ color: 'var(--theme-accent)' }} size={20} /></button>
                        <button onClick={() => addNodeAtCenter('F')} title="Nuova Femmina (F)" className="p-1.5 theme-hover rounded shrink-0"><Circle className="text-pink-600" size={20} /></button>

                        <div className="h-4 w-px bg-gray-300 opacity-30 mx-1 shrink-0" />

                        <button onClick={addParentsToSelection} className="p-1.5 theme-hover rounded shrink-0" aria-label="Aggiungi Genitori" title="Aggiungi Genitori"><UserPlus size={18} /></button>
                        <button onClick={addSpouseToSelection} className="p-1.5 theme-hover rounded shrink-0" aria-label="Aggiungi Partner" title="Aggiungi Partner"><Heart size={18} /></button>
                        <button onClick={addChildToSelection} className="p-1.5 theme-hover rounded shrink-0" aria-label="Aggiungi Figlio" title="Aggiungi Figlio"><Baby size={18} /></button>
                        <button onClick={createGroup} aria-label="Gruppo" title="Gruppo" className="p-1.5 theme-hover rounded shrink-0"><Users size={20} /></button>

                        {/* --- CORREZIONE QUI (Rimosso il doppio <<) --- */}
                        <button onClick={() => addStickyNoteAtCursor()} title="Aggiungi Nota (N)" className="p-1.5 theme-hover rounded shrink-0" style={{ color: '#f59e0b' }}>
                            <StickyNote size={20} />
                        </button>

                        <div className="h-4 w-px bg-gray-300 opacity-30 mx-1 shrink-0" />
                        <button onClick={autoLayout} className="p-1.5 theme-hover rounded shrink-0" style={{ color: 'var(--theme-accent)' }} aria-label="Auto-Layout" title="Auto-Layout"><Network size={18} /></button>
                        <button onClick={autoLayoutCM} className="p-1.5 theme-hover rounded shrink-0" style={{ color: 'var(--theme-accent)' }} aria-label="Layout Genogramma (Carter & McGoldrick)" title="Layout Genogramma (Carter & McGoldrick)"><GitBranch size={18} /></button>
                        <button onClick={evitaSovrapposizioni} className="p-1.5 theme-hover rounded shrink-0" style={{ color: 'var(--theme-accent)' }} aria-label="Evita sovrapposizioni" title="Evita sovrapposizioni (fa spazio ai nomi, sposta chi copre qualcuno)"><AlignHorizontalSpaceAround size={18} /></button>
                        <button ref={circBtnRef} onClick={() => setShowCircPanel(v => !v)} className="p-1.5 theme-hover rounded shrink-0" style={{ color: 'var(--theme-accent)' }} aria-label="Valutazioni circonflesse (Olson)" aria-expanded={showCircPanel} title="Valutazioni circonflesse (Olson)"><CircleDot size={18} /></button>
                        {showCircPanel && (() => {
                            const r = circBtnRef.current?.getBoundingClientRect();
                            const lista = groups.filter(g => g.type === 'circumplex');
                            return (
                                // fixed + z-[70]: sopra l'header (z-60) e il pannello proprietà (z-50), senza farsi tagliare dalla barra scorrevole
                                <div ref={circPanelRef} className="fixed z-[70] w-72 max-h-[60vh] overflow-y-auto rounded-lg border shadow-xl p-2 theme-panel theme-border"
                                    style={{ top: (r?.bottom ?? 56) + 6, left: Math.max(8, Math.min((r?.left ?? 8), window.innerWidth - 296)) }}>
                                    <div className="text-[9px] font-bold uppercase opacity-45 px-1 pb-1">Valutazioni circonflesse (Olson)</div>
                                    {lista.length === 0 ? (
                                        <p className="text-xs opacity-60 p-2">Nessuna valutazione. Crea un gruppo e scegli il tipo «Circonflesso di Olson».</p>
                                    ) : (
                                        <ul role="list" className="space-y-1">
                                            {lista.map(g => {
                                                const cv = g.circumplex ?? VALORI_INIZIALI;
                                                return (
                                                    <li key={g.id} className="flex items-center gap-1">
                                                        <button className="flex-1 min-w-0 flex items-center gap-2 p-1 rounded theme-hover text-left" aria-label={`Seleziona il gruppo ${g.label}`}
                                                            onClick={() => { setSelectedGroupIds([g.id]); setSelectedNodeIds([]); }}>
                                                            <svg width={28} height={28} className="shrink-0" aria-hidden="true"><CircumplexGlyph valori={cv} x={0} y={0} size={28} colori={circColori} /></svg>
                                                            <span className="min-w-0">
                                                                <span className="block text-xs font-semibold truncate">{g.label}</span>
                                                                <span className="block text-[10px] opacity-60">{tipoSistema(cv).label}</span>
                                                            </span>
                                                        </button>
                                                        <button className="p-1.5 rounded theme-hover shrink-0" aria-pressed={!!g.hidden}
                                                            aria-label={g.hidden ? `Mostra ${g.label} nel disegno` : `Nascondi ${g.label} dal disegno`}
                                                            title={g.hidden ? 'Mostra nel disegno' : 'Nascondi dal disegno'}
                                                            onClick={() => updateGroups(groups.map(x => x.id === g.id ? { ...x, hidden: !x.hidden } : x))}>
                                                            {g.hidden ? <EyeOff size={16} /> : <Eye size={16} />}
                                                        </button>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    )}
                                    {lista.length > 0 && (
                                        <div className="flex items-center gap-2 pt-2 mt-2 border-t theme-border text-xs">
                                            <span className="opacity-70">Esporta tutti:</span>
                                            <button className="px-2 py-0.5 rounded border theme-border theme-hover" onClick={() => esportaCircumplex(null, 'png')}>PNG</button>
                                            <button className="px-2 py-0.5 rounded border theme-border theme-hover" onClick={() => esportaCircumplex(null, 'svg')}>SVG</button>
                                        </div>
                                    )}
                                </div>
                            );
                        })()}
                        <button onClick={() => setShowMinuchin(true)} className="p-1.5 theme-hover rounded shrink-0" style={{ color: 'var(--theme-accent)' }} aria-label="Mappe Strutturali (Minuchin)" title="Mappe Strutturali (Minuchin)"><Boxes size={18} /></button>
                        <button onClick={apriCicloDallaBarra} className="p-1.5 theme-hover rounded shrink-0 flex items-center gap-1 text-xs font-semibold whitespace-nowrap" style={{ color: 'var(--theme-accent)' }} aria-label="Ciclo di vita" aria-pressed={!!cicloAperto} title="Ciclo di vita (eventi in ordine di data)"><ListOrdered size={18} /><span className="hidden md:inline">Ciclo di vita</span></button>
                        <button onClick={() => setShowImageImport(true)} className="p-1.5 theme-hover rounded shrink-0" style={{ color: 'var(--theme-accent)' }} aria-label="Importa genogramma da immagine" title="Importa da immagine (foto o scansione)"><ScanLine size={18} /></button>
                        <div className="h-4 w-px bg-gray-300 opacity-30 mx-1 shrink-0" />

                        <button onClick={() => alignNodes('h')} className="p-1.5 theme-hover rounded shrink-0" title="Allinea Orizzontale"><AlignJustify size={18} /></button>
                        <button onClick={() => alignNodes('v')} className="p-1.5 theme-hover rounded shrink-0" title="Allinea Verticale"><AlignJustify className="rotate-90" size={18} /></button>
                        <button onClick={() => balanceGenerations('align-children')} className="p-1.5 theme-hover rounded shrink-0" title="Centra Figli"><ArrowDownToLine size={18} style={{ color: 'var(--theme-accent)' }} /></button>
                        <button onClick={() => balanceGenerations('align-parents')} className="p-1.5 theme-hover rounded shrink-0" title="Centra Genitori"><ArrowUpToLine size={18} style={{ color: 'var(--theme-accent)' }} /></button>

                        <div className="h-4 w-px bg-gray-300 opacity-30 mx-1 shrink-0" />
                        <button onClick={() => alignNodes('circle')} className="p-1.5 theme-hover rounded shrink-0" title="Cerchio"><CircleDashed size={18} /></button>
                        <button onClick={() => alignNodes('grid')} className="p-1.5 theme-hover rounded shrink-0" title="Griglia"><Grid3X3 size={18} /></button>
                        <button onClick={() => alignNodes('diagonal')} className="p-1.5 theme-hover rounded shrink-0" title="Diagonale"><TrendingUp size={18} /></button>

                        <div className="h-4 w-px bg-gray-300 opacity-30 mx-1 shrink-0" />
                        <button onClick={() => setSnapToGrid(!snapToGrid)} className={`p-1.5 rounded shrink-0 ${snapToGrid ? 'bg-black/10 dark:bg-white/10' : 'theme-hover'}`} title="Snap Griglia"><Grip size={18} /></button>
                        <button onClick={() => setSelectionMode(!selectionMode)} className={`p-1.5 rounded shrink-0 ${selectionMode ? 'bg-black/10 dark:bg-white/10' : 'theme-hover'}`} title="Mod. Selezione"><MousePointer2 size={18} /></button>
                        <button onClick={() => setShowDesigner(true)} className="p-1.5 theme-hover rounded shrink-0" title="Stili"><Edit3 size={18} /></button>
                        <div className="flex items-center gap-1 border-l pl-2 dark:border-gray-700">
                            <label className="text-xs text-gray-500 whitespace-nowrap ml-1">Testo Nodo:</label>
                            <select
                                value={showLabels}
                                onChange={(e) => setShowLabels(e.target.value as any)}
                                className="bg-transparent text-xs p-1 rounded border hover:bg-black/5 dark:border-gray-600 dark:hover:bg-white/5 outline-none"
                            >
                                <option value="age" className="text-black">Età</option>
                                <option value="year" className="text-black">Anno</option>
                                <option value="date" className="text-black">Data</option>
                                <option value="none" className="text-black">Nessuno</option>
                            </select>
                        </div>
                        <button onClick={() => setShowPeopleList(v => !v)} className={`p-1.5 rounded shrink-0 ${showPeopleList ? 'bg-black/10 dark:bg-white/10' : 'theme-hover'}`} aria-pressed={showPeopleList} aria-label="Elenco persone" title="Elenco persone (accessibile da tastiera)"><Users size={18} /></button>
                        <button onClick={() => setShowLegend(!showLegend)} className={`p-1.5 rounded shrink-0 ${showLegend ? 'bg-black/10 dark:bg-white/10' : 'theme-hover'}`} title="Mostra Legenda"><Info size={18} /></button>
                </div>
                {toolbarOverflow && (
                    <div className="pointer-events-none absolute inset-y-0 right-0 w-10" style={{ background: `linear-gradient(to right, transparent, ${currentTheme.colors.bgPanel})` }} />
                )}
            </div>

            {/* --- MAIN AREA --- */}
            <div className="flex-1 flex overflow-hidden relative print:overflow-visible">
                {/* Regione live: unico canale con cui uno screen reader percepisce
                    cosa succede sul canvas. */}
                <div aria-live="polite" role="status" className="sr-only">{liveMessage}</div>

                {showPeopleList && (
                    <PeopleListPanel nodes={nodes} edges={edges} selectedNodeIds={selectedNodeIds}
                        darkMode={darkMode} theme={currentTheme}
                        onSelect={selectPersonFromList} onClose={() => setShowPeopleList(false)} />
                )}

                <div
                    ref={containerRef}
                    className="flex-1 overflow-auto relative"
                    style={{ touchAction: 'none' }}
                >
                    <div style={{ width: CANVAS_SIZE, height: CANVAS_SIZE }} className="relative print:w-full print:h-full">
                        {/* Background Grid */}
                        <div className="absolute inset-0 opacity-10 pointer-events-none print:hidden" style={{ backgroundImage: `radial-gradient(currentColor 1px, transparent 1px)`, backgroundSize: `${GRID_SIZE}px ${GRID_SIZE}px`, color: 'var(--theme-text-muted)' }} />
                        {/* Snap Grid overlay: stronger dots at SNAP_SIZE intervals */}
                        {snapToGrid && <div className="absolute inset-0 opacity-20 pointer-events-none print:hidden" style={{ backgroundImage: `radial-gradient(currentColor 1.5px, transparent 1.5px)`, backgroundSize: `${SNAP_SIZE}px ${SNAP_SIZE}px`, color: 'var(--theme-text-muted)' }} />}

                        <svg
                            ref={svgRef}
                            width={CANVAS_SIZE} height={CANVAS_SIZE}
                            role="application"
                            aria-label={`Canvas del genogramma: ${nodes.length} persone, ${edges.length} relazioni`}
                            className={`block touch-none ${isPanMode ? (dragState?.active ? 'cursor-grabbing' : 'cursor-grab') : ''}`}
                            style={{ touchAction: 'none' }}

                            // 1. Gestione Menu Contestuale
                            onContextMenu={(e) => {
                                e.preventDefault(); // Uccidi il menu nativo di Android SEMPRE
                                e.stopPropagation();
                                // Nota: non chiamiamo handleContextMenu qui perché usiamo handleCanvasDown (bottone) 
                                // o il timer (dito) per aprirlo.
                            }}

                            // 2. Gestione Logica Principale (Click, Penna, Long Press Dito)
                            onPointerDown={handleCanvasDown}

                            // 3. Gestione Zoom (Pinch)
                            onTouchStart={handleTouchStart}
                            onTouchMove={handleTouchMove}
                            onTouchEnd={handleTouchEnd}
                        >
                            <g
                                ref={groupRef}
                                transform={`scale(${zoom})`} style={{ transformOrigin: `${CENTER_POS}px ${CENTER_POS}px` }}>
                                {/* GRUPPI (Sfondo e Label) */}
                                {groups.map(g => {
                                    if (g.hidden) return null;
                                    const geom = getGroupGeometry(g, nodes);
                                    if (!geom) return null;
                                    const { d: pathD } = geom;
                                    const isCirc = g.type === 'circumplex';

                                    const isSel = selectedGroupIds.includes(g.id);
                                    const gColor = tinta(g.color, (g.color === '#000000' && darkMode) ? '#ffffff' : g.color);

                                    // Etichetta sopra il punto più alto del contorno: con un gruppo a
                                    // L il baricentro può cadere fuori dalla forma, e l'etichetta finiva
                                    // a galleggiare sopra persone che nel gruppo non ci sono.
                                    const labelX = g.labelPos ? g.labelPos.x : geom.top.x;
                                    const labelY = g.labelPos ? g.labelPos.y : geom.top.y - 20;
                                    const glyphPos = isCirc ? glyphPosOf(g, geom) : { x: 0, y: 0 };

                                    return (
                                        <g key={g.id} onClick={(e) => { e.stopPropagation(); setSelectedGroupIds([g.id]); setSelectedNodeIds([]); }}>
                                            <path
                                                d={pathD}
                                                fill={gColor}
                                                fillRule="evenodd"
                                                fillOpacity={isCirc ? 0.03 : 0.05}
                                                stroke={gColor}
                                                // il circonflesso è una valutazione, non un raggruppamento: contorno a puntini per distinguerlo a colpo d'occhio
                                                strokeDasharray={isCirc ? '1.5 6' : '10,5'}
                                                strokeLinecap={isCirc ? 'round' : undefined}
                                                strokeWidth={isCirc ? (isSel ? 3.5 : 2.5) : (isSel ? 3 : 2)}
                                                strokeLinejoin="round"
                                                className={isSel ? 'stroke-blue-500 cursor-move' : 'cursor-pointer'}
                                                onPointerDown={(e) => { e.stopPropagation(); setSelectedGroupIds([g.id]); setSelectedNodeIds([]); }}
                                            />
                                            {g.showLabel !== false && (
                                                <g
                                                    transform={`translate(${labelX}, ${labelY})`}
                                                    className="cursor-move"
                                                    onPointerDown={(e) => {
                                                        e.stopPropagation(); e.preventDefault();
                                                        const { x, y } = getEventCoords(e);
                                                        dragRef.current = {
                                                            active: true, type: 'group-label', sourceId: g.id,
                                                            startX: x, startY: y, currX: x, currY: y,
                                                            initialNodePositions: { [g.id]: { x: labelX, y: labelY } },
                                                            pointerId: e.pointerId
                                                        };
                                                        setDragState({ ...dragRef.current });
                                                    }}
                                                >
                                                    <rect x={-(g.label.length * 4) - 10} y="-12" width={(g.label.length * 8) + 20} height="24" fill={currentTheme.colors.bgPanel} fillOpacity="0.8" rx="4" stroke={isSel ? 'blue' : 'transparent'} />
                                                    <text textAnchor="middle" dy="5" fill={gColor} className="geno-nucleo text-xs font-bold uppercase select-none pointer-events-none">{g.label}</text>
                                                </g>
                                            )}
                                            {isCirc && (
                                                // parte del disegno (niente data-ui): finisce nelle esportazioni.
                                                // Trascinabile come l'etichetta: in automatico può cadere su una persona.
                                                <g
                                                    className="cursor-move"
                                                    style={{ touchAction: 'none' }}
                                                    onClick={(e) => e.stopPropagation()}
                                                    onPointerDown={(e) => {
                                                        e.stopPropagation(); e.preventDefault();
                                                        setSelectedGroupIds([g.id]); setSelectedNodeIds([]);
                                                        const { x, y } = getEventCoords(e);
                                                        dragRef.current = {
                                                            active: true, type: 'group-glyph', sourceId: g.id,
                                                            startX: x, startY: y, currX: x, currY: y,
                                                            initialNodePositions: { [g.id]: glyphPos },
                                                            pointerId: e.pointerId
                                                        };
                                                        setDragState({ ...dragRef.current });
                                                    }}
                                                >
                                                    <CircumplexGlyph valori={g.circumplex ?? VALORI_INIZIALI} size={GLYPH_SIZE} colori={circColori} x={glyphPos.x} y={glyphPos.y} />
                                                </g>
                                            )}
                                        </g>
                                    );
                                })}

                                {/* fondo trascinabile della selezione multipla: sotto linee e persone (vedi SelectionTransformer) */}
                                <SelectionTransformer layer="fondo" nodes={nodes} selectedIds={selectedNodeIds} onHandleDown={handleTransformStart} onMove={handleSelectionDrag} />

                                {/* ARCHI AGGIORNATI (V7 - Bezier Perfect Match) */}
                                {edges.map(e => {
                                    const ep = endpointsOf(e);
                                    if (!ep) return null;
                                    const { start, end, tNode } = ep;
                                    if (childConnectors.hidden.has(e.id)) return null;
                                    const customConf = customPresets.find(p => p.id === e.type);
                                    return <g key={e.id} data-edge={e.id} onClick={(ev) => { ev.stopPropagation(); handleEdgeClick(edgeGroupOf(e.id), ev); }}><ConnectionLine edge={e} start={start} end={end} isSelected={selectedEdgeIds.includes(e.id)} darkMode={darkMode} customConfig={customConf} onAddChild={(ev: any, eid: string) => handleEdgeAction(ev, eid)} isTargetGroup={groups.some(g => g.id === e.toId)} tNode={tNode} /></g>
                                })}

                                {/* MANIGLIE ANCORA: relazione selezionata con estremo su un gruppo.
                                    Trascina il pallino per far scorrere il punto di aggancio lungo
                                    il perimetro organico del gruppo. */}
                                {selectedEdgeIds.length === 1 && (() => {
                                    const ed = edges.find(x => x.id === selectedEdgeIds[0]);
                                    if (!ed) return null;
                                    const acc = currentTheme.colors.accent;
                                    const ends: ('from' | 'to')[] = ['from', 'to'];
                                    return <g data-ui="1">{ends.map(end => {
                                        const gid = end === 'from' ? ed.fromId : ed.toId;
                                        const g = groups.find(x => x.id === gid);
                                        if (!g) return null;
                                        const geom = getGroupGeometry(g, nodes);
                                        if (!geom) return null;
                                        const t = end === 'from' ? ed.fromAnchor : ed.toAnchor;
                                        const p = t !== undefined
                                            ? getPointOnOrganicPerimeter(geom.controlPoints, t)
                                            : getClosestPointOnPolygon(geom.expandedPoints, getEntityCenter(end === 'from' ? ed.toId : ed.fromId, nodes, groups) || { x: geom.cx + 100, y: geom.cy });
                                        return (
                                            <g key={end} transform={`translate(${p.x}, ${p.y})`} className="cursor-move" style={{ touchAction: 'none' }}
                                                onPointerDown={(e) => {
                                                    e.stopPropagation(); e.preventDefault();
                                                    dragRef.current = {
                                                        active: true, type: 'edge-anchor', sourceId: ed.id,
                                                        anchorEnd: end, anchorGroupId: gid,
                                                        startX: p.x, startY: p.y, currX: p.x, currY: p.y,
                                                        pointerId: e.pointerId
                                                    };
                                                    setDragState({ ...dragRef.current });
                                                }}>
                                                <circle r={9} fill={acc} stroke="white" strokeWidth={2} style={{ filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.35))' }} />
                                                <circle r={3} fill="white" />
                                                <title>Trascina per spostare l'aggancio sul perimetro</title>
                                            </g>
                                        );
                                    })}</g>;
                                })()}

                                {/* DRAG LINES */}
                                {dragState && dragState.type !== 'move' && dragState.type !== 'box' && dragState.type !== 'pan' && (<line x1={dragState.startX} y1={dragState.startY} x2={dragState.currX} y2={dragState.currY} stroke="gray" strokeDasharray="5,5" />)}
                                {dragState && dragState.type === 'move' && selectedNodeIds.map(nid => {
                                    const n = nodes.find(no => no.id === nid); if (!n) return null;
                                    const init = dragRef.current?.initialNodePositions?.[nid]; if (!init) return null;
                                    const dx = dragState.currX - dragState.startX; const dy = dragState.currY - dragState.startY;
                                    let nx = init.x + dx; let ny = init.y + dy;
                                    if (snapToGrid) { nx = Math.round(nx / SNAP_SIZE) * SNAP_SIZE; ny = Math.round(ny / SNAP_SIZE) * SNAP_SIZE; }
                                    return <rect key={nid} x={nx} y={ny} width={NODE_WIDTH} height={NODE_HEIGHT} fill="none" stroke="gray" strokeDasharray="2,2" />
                                })}

                                {/* CARTIGLIO: cornice attorno alle persone in attesa di assegnazione */}
                                {(() => {
                                    const staged = nodes.filter(n => n.inAttesa);
                                    if (!staged.length) return null;
                                    const x1 = Math.min(...staged.map(n => n.x)) - 45, x2 = Math.max(...staged.map(n => n.x)) + NODE_WIDTH + 45;
                                    const y1 = Math.min(...staged.map(n => n.y)) - 72, y2 = Math.max(...staged.map(n => n.y)) + NODE_HEIGHT + 40;
                                    const w = Math.max(x2 - x1, 260);
                                    const acc = currentTheme.colors.accent;
                                    return (
                                        <g pointerEvents="none">
                                            <rect x={x1} y={y1} width={w} height={y2 - y1} rx={16}
                                                fill={acc} fillOpacity={0.05} stroke={acc} strokeOpacity={0.55} strokeWidth={1.5} strokeDasharray="8,6" />
                                            <text className="geno-cartiglio" x={x1 + w / 2} y={y1 + 22} textAnchor="middle" fontSize={12} fontWeight={700} fill={acc} letterSpacing={1}>DA SISTEMARE</text>
                                            <text x={x1 + w / 2} y={y1 + 38} textAnchor="middle" fontSize={9} fill={currentTheme.colors.textMuted}>persone da collocare: trascinale nel genogramma</text>
                                        </g>
                                    );
                                })()}

                                {/* OVERLAY MINUCHIN: relazioni della mappa scelta sopra il genogramma */}
                                {overlayMapId && (() => {
                                    const mp = structuralMaps.find(x => x.id === overlayMapId);
                                    return mp ? <MinuchinOverlay map={mp} nodes={nodes} /> : null;
                                })()}

                                {/* Suggerimento sul canvas vuoto: senza, l'editor nuovo non
                                    dava alcuna indicazione su come iniziare. */}
                                {nodes.length === 0 && stickyNotes.length === 0 && (
                                    <g pointerEvents="none" opacity={0.55}>
                                        <text x={CENTER_POS} y={CENTER_POS - 18} textAnchor="middle" fontSize={17} fontWeight={700} fill={currentTheme.colors.text}>
                                            Inizia il genogramma
                                        </text>
                                        <text x={CENTER_POS} y={CENTER_POS + 8} textAnchor="middle" fontSize={13} fill={currentTheme.colors.textMuted}>
                                            Premi M o F per aggiungere una persona sotto il cursore
                                        </text>
                                        <text x={CENTER_POS} y={CENTER_POS + 28} textAnchor="middle" fontSize={13} fill={currentTheme.colors.textMuted}>
                                            oppure clicca col tasto destro sulla tela
                                        </text>
                                    </g>
                                )}

                                {/* NODI */}
                                {nodes.map(n => {
                                    // Feedback visivo durante modifica gruppo
                                    const isMemberOfEditing = editingGroupId
                                        ? groups.find(g => g.id === editingGroupId)?.memberIds.includes(n.id)
                                        : false;

                                    return (
                                        <g key={n.id}
                                            // CAMBIATO DA onMouseDown/TouchStart A onPointerDown
                                            onPointerDown={(e) => handleNodeDown(e, n.id)}
                                            style={{ touchAction: 'none' }} // Importante per la penna
                                        >
                                            {/* Highlight se membro durante editing */}
                                            {editingGroupId && (
                                                <circle
                                                    cx={n.x + NODE_WIDTH / 2} cy={n.y + NODE_HEIGHT / 2}
                                                    r={NODE_WIDTH}
                                                    fill="none"
                                                    stroke={isMemberOfEditing ? "#22c55e" : "transparent"}
                                                    strokeWidth={3}
                                                    strokeDasharray={isMemberOfEditing ? "" : "4,2"}
                                                    className="pointer-events-none transition-all duration-300"
                                                    opacity={isMemberOfEditing ? 1 : 0.3}
                                                />
                                            )}

                                            <NodeShape node={n} isSelected={selectedNodeIds.includes(n.id)} showLabelType={showLabels} darkMode={darkMode} onHandleDown={handleHandleDown} selectionMode={selectionMode} onRename={(id: string, name: string) => updateNodes(prev => prev.map(no => no.id === id ? { ...no, name } : no))} autoEdit={daNominare === n.id} onAutoEdit={() => setDaNominare(null)} />
                                        </g>
                                    );
                                })}

                                {/* PUNTI INTERMEDI della relazione selezionata: un pallino per ogni
                                    punto (trascina per spostarlo, doppio clic per toglierlo) e un "+"
                                    a metà di ogni tratto (trascina per piegare lì la linea). Solo per
                                    relazioni libere: coppia, figli e gemelli hanno un tracciato
                                    convenzionale. data-ui: non finiscono nelle esportazioni. */}
                                {selectedEdgeIds.length === 1 && (() => {
                                    const ed = edges.find(x => x.id === selectedEdgeIds[0]);
                                    if (!ed || !isReroutable(ed.type)) return null;
                                    const ep = endpointsOf(ed);
                                    if (!ep) return null;
                                    const wps = ed.waypoints || [];
                                    const pts = [ep.start, ...wps, ep.end];
                                    const acc = currentTheme.colors.accent;
                                    const k = 1 / Math.max(zoom, 0.35);   // maniglie di misura costante sullo schermo
                                    const startDrag = (e: React.PointerEvent, index: number) => {
                                        e.stopPropagation(); e.preventDefault();
                                        const { x, y } = getEventCoords(e);
                                        dragRef.current = { active: true, type: 'edge-waypoint', sourceId: ed.id, waypointIndex: index, startX: x, startY: y, currX: x, currY: y, pointerId: e.pointerId };
                                        setDragState({ ...dragRef.current });
                                    };
                                    return <g data-ui="1">
                                        {pts.slice(1).map((p, i) => {
                                            const a = pts[i];
                                            const m = { x: (a.x + p.x) / 2, y: (a.y + p.y) / 2 };
                                            if (Math.hypot(p.x - a.x, p.y - a.y) < 50 * k) return null;   // tratto troppo corto per un "+"
                                            return <g key={'add' + i} transform={`translate(${m.x},${m.y}) scale(${k})`} className="cursor-copy" style={{ touchAction: 'none' }}
                                                onClick={ev => ev.stopPropagation()}
                                                onPointerDown={ev => {
                                                    setEdges(prev => prev.map(x => x.id === ed.id ? { ...x, waypoints: [...wps.slice(0, i), { x: Math.round(m.x), y: Math.round(m.y) }, ...wps.slice(i)] } : x));
                                                    startDrag(ev, i);
                                                }}>
                                                <circle r={11} fill="transparent" />
                                                <circle r={6.5} fill={currentTheme.colors.bgPanel} stroke={acc} strokeWidth={1.5} opacity={0.9} />
                                                <path d="M -3 0 H 3 M 0 -3 V 3" stroke={acc} strokeWidth={1.6} strokeLinecap="round" />
                                                <title>Trascina per piegare la linea qui</title>
                                            </g>;
                                        })}
                                        {wps.map((w, i) => (
                                            <g key={'wp' + i} transform={`translate(${w.x},${w.y}) scale(${k})`} className="cursor-move" style={{ touchAction: 'none' }}
                                                onClick={ev => ev.stopPropagation()}
                                                onPointerDown={ev => startDrag(ev, i)}
                                                onDoubleClick={ev => {
                                                    ev.stopPropagation();
                                                    updateEdges(prev => prev.map(x => x.id === ed.id ? { ...x, waypoints: wps.filter((_, j) => j !== i) } : x));
                                                }}>
                                                <circle r={12} fill="transparent" />
                                                <circle r={7} fill={acc} stroke="white" strokeWidth={2} style={{ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.3))' }} />
                                                <title>Trascina per spostare il punto · doppio clic per toglierlo</title>
                                            </g>
                                        ))}
                                    </g>;
                                })()}

                                {/* LEGENDA */}
                                {(() => { if (!showLegend) return null; const b = getContentBounds(); return <Legend x={b.minX - 350} y={b.minY} darkMode={darkMode} nodes={nodes} edges={edges} />; })()}

                                {dragState && dragState.type === 'box' && (<rect x={Math.min(dragState.startX, dragState.currX)} y={Math.min(dragState.startY, dragState.currY)} width={Math.abs(dragState.currX - dragState.startX)} height={Math.abs(dragState.currY - dragState.startY)} fill="rgba(0,0,255,0.1)" stroke="blue" />)}
                                {/* LAYER MANIGLIE GRUPPI (Sincronizzato) */}
                                {groups.map(g => {
                                    if (!selectedGroupIds.includes(g.id) || g.hidden) return null;

                                    const geom = getGroupGeometry(g, nodes);
                                    if (!geom) return null;
                                    const { cx, cy } = geom;
                                    // Bordi REALI del blob: le maniglie stanno FUORI, mai sopra i membri
                                    const blobMinX = Math.min(...geom.expandedPoints.map(p => p.x));
                                    const blobMaxY = Math.max(...geom.expandedPoints.map(p => p.y));

                                    return (
                                        <g key={`handles-${g.id}`} data-ui="1">
                                            {/* 1. Maniglia LINK (Gialla - Sinistra, fuori dal blob) */}
                                            <g transform={`translate(${blobMinX - 18}, ${cy})`}
                                                className="cursor-crosshair"
                                                style={{ touchAction: 'none' }}
                                                onPointerDown={(e) => {
                                                    e.stopPropagation(); e.preventDefault();

                                                    handleGroupDown(e, g.id);
                                                }}
                                            >
                                                <rect x={-10} y={-10} width={20} height={20} rx={4} fill="#f59e0b" stroke="white" strokeWidth={2} style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.2))' }} />
                                                <Waypoints size={12} x={-6} y={-6} color="white" />
                                                <title>Crea Relazione</title>
                                            </g>

                                            {/* 2. Maniglia PADDING (Viola - Basso) */}
                                            <g transform={`translate(${cx}, ${blobMaxY + 14})`}
                                                className="cursor-ns-resize"
                                                style={{ touchAction: 'none' }}
                                                onPointerDown={(e) => {
                                                    e.stopPropagation(); e.preventDefault();

                                                    const { x, y } = getEventCoords(e);
                                                    dragRef.current = {
                                                        active: true, type: 'group-padding', sourceId: g.id,
                                                        startX: x, startY: y, currX: x, currY: y,
                                                        initialPadding: g.customPadding ?? 23,
                                                        pointerId: e.pointerId
                                                    } as any;
                                                    setDragState({ ...dragRef.current });
                                                }}
                                            >
                                                <path d="M0 -8 L8 0 L0 8 L-8 0 Z" fill="#8b5cf6" stroke="white" strokeWidth={2} style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.2))' }} />
                                                <title>Regola Grandezza</title>
                                            </g>
                                        </g>
                                    );
                                })}
                                {/* --- STICKY NOTES LAYER --- */}
                                {stickyNotes.map(note => (
                                    <StickyNoteShape
                                        key={note.id}
                                        note={note}
                                        zoom={zoom}
                                        isSelected={selectedNoteIds.includes(note.id)}
                                        // CAMBIATO DA onMouseDown A onPointerDown
                                        onPointerDown={(e) => handleNoteDown(e, note.id)}
                                        onUpdate={(updatedNote) => {
                                            setStickyNotes(prev => prev.map(n => n.id === updatedNote.id ? updatedNote : n));
                                        }}
                                    />
                                ))}
                                {/* WIDGET TRASFORMAZIONE */}
                                <SelectionTransformer
                                    nodes={nodes}
                                    selectedIds={selectedNodeIds}
                                    onHandleDown={handleTransformStart}
                                    onMove={handleSelectionDrag}
                                />
                            </g>
                        </svg>
                    </div>
                </div>

                {cicloAperto && (
                    <LifeCyclePanel cycles={lifeCycles} onChange={cambiaCicli} soggetto={cicloAperto.soggetto}
                        onSoggetto={soggetto => setCicloAperto({ soggetto })} onClose={() => setCicloAperto(null)}
                        nodes={nodes} groups={groups} theme={currentTheme}
                        onSelectPerson={mostraDalCiclo} onCreatePeople={creaCitate} onPrint={stampaCiclo} />
                )}

                {/* --- SIDEBAR PROPRIETÀ UNIFICATA --- */}
                {(selectedNodeIds.length > 0 || selectedEdgeIds.length > 0 || selectedGroupIds.length > 0 || selectedNoteIds.length > 0) && (
                    <div className="props-panel w-80 border-l p-4 overflow-y-auto theme-panel theme-border print:hidden flex flex-col h-full shadow-xl z-50">

                        {/* Header Sidebar con Deselezione Totale */}
                        <h3 className="font-bold mb-4 flex justify-between items-center shrink-0">
                            Proprietà
                            <button
                                onClick={() => {
                                    setSelectedNodeIds([]);
                                    setSelectedEdgeIds([]);
                                    setSelectedGroupIds([]);
                                    setSelectedNoteIds([]); // <--- Reset Note
                                }}
                                className="p-1 hover:bg-red-100 hover:text-red-600 rounded transition-colors"
                                title="Chiudi pannello proprietà"
                                aria-label="Chiudi pannello proprietà"
                            >
                                <X size={18} />
                            </button>
                        </h3>

                        <div className="flex-1 overflow-y-auto custom-scrollbar space-y-6">

                            {selectedNodeIds.length > 1 && (
                                <div className="space-y-2">
                                    <p className="text-xs opacity-70">{selectedNodeIds.length} persone selezionate</p>
                                    {bottoneCiclo({ memberIds: selectedNodeIds })}
                                </div>
                            )}

                            {/* 1. PROPRIETÀ NODO (PERSONA) */}
                            {selectedNode && (
                                <div className="space-y-3 animate-in fade-in slide-in-from-right-4 duration-200">
                                    {bottoneCiclo({ memberIds: [selectedNode.id] })}
                                    <div className="text-[9px] font-bold uppercase opacity-45">Anagrafica</div>
                                    <Campo titolo="Nome"><input className="w-full border p-1 rounded bg-transparent theme-border font-bold" value={selectedNode.name} onChange={e => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, name: e.target.value } : n))} placeholder="Nome" /></Campo>
                                    <Campo titolo="Etichetta"><input className="w-full border p-1 rounded bg-transparent theme-border" value={selectedNode.label || ''} onChange={e => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, label: e.target.value } : n))} placeholder="es. Padre, Madre" /></Campo>
                                    <Campo titolo="Professione"><input className="w-full border p-1 rounded bg-transparent theme-border" value={selectedNode.profession || ''} onChange={e => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, profession: e.target.value } : n))} placeholder="" /></Campo>
                                    <div className="flex gap-2">
                                        <Campo titolo="Ordine di nascita" className="w-1/2"><input type="number" min="1" className="w-full border p-1 rounded bg-transparent theme-border" value={selectedNode.birthOrder ?? ''} onChange={e => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, birthOrder: e.target.value === '' ? undefined : parseInt(e.target.value) } : n))} placeholder="es. 2" title="Ordine di nascita esplicito: usato dal layout C&M quando mancano le date" /></Campo>
                                        <Campo titolo="Anno immigrazione" className="w-1/2"><input className="w-full border p-1 rounded bg-transparent theme-border" value={selectedNode.immigrationYear || ''} onChange={e => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, immigrationYear: e.target.value } : n))} placeholder="" /></Campo>
                                    </div>
                                    <div className="flex gap-2">
                                        <Campo titolo="Titolo di studio" className="w-1/2"><input className="w-full border p-1 rounded bg-transparent theme-border" value={selectedNode.education || ''} onChange={e => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, education: e.target.value } : n))} placeholder="" /></Campo>
                                        <Campo titolo="Religione" className="w-1/2"><input className="w-full border p-1 rounded bg-transparent theme-border" value={selectedNode.religion || ''} onChange={e => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, religion: e.target.value } : n))} placeholder="" /></Campo>
                                    </div>
                                    <Campo titolo="Etnia / origine culturale"><input className="w-full border p-1 rounded bg-transparent theme-border" value={selectedNode.ethnicity || ''} onChange={e => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, ethnicity: e.target.value } : n))} placeholder="" /></Campo>
                                    <Campo titolo="Nascita"><CampoNascita key={selectedNode.id} className="w-full border p-1 rounded bg-transparent theme-border" value={selectedNode.birthDate}
                                        onChange={v => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, birthDate: v } : n))}
                                        onCommit={v => {
                                            // un'età digitata diventa l'anno di nascita, così si aggiorna col tempo
                                            const id = selectedNode.id;
                                            const conv = ageToBirthYear(v, selectedNode.deceased ? selectedNode.deathDate : undefined);
                                            if (conv !== v) updateNodes(prev => prev.map(n => n.id === id ? { ...n, birthDate: conv } : n));
                                        }}
                                        placeholder="data, anno oppure l'età"
                                        title="Puoi scrivere una data (12/05/1981), un anno (1981) o direttamente l'età: l'età viene convertita nell'anno di nascita, così resta aggiornata col passare del tempo." /></Campo>
                                    {selectedNode.deceased && (
                                        <Campo titolo="Morte"><input className="w-full border p-1 rounded bg-transparent theme-border" value={selectedNode.deathDate || ''} onChange={e => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, deathDate: e.target.value } : n))} placeholder="data o anno" /></Campo>
                                    )}
                                    {selectedNode.deceased && (
                                        <Campo titolo="Causa del decesso"><input className="w-full border p-1 rounded bg-transparent theme-border" value={selectedNode.causeOfDeath || ''} onChange={e => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, causeOfDeath: e.target.value } : n))} placeholder="" /></Campo>
                                    )}

                                    <div className="text-[9px] font-bold uppercase opacity-45 pt-2">Visualizzazione</div>
                                    <div className="flex items-center gap-2 mb-1">
                                        <input
                                            type="checkbox"
                                            id="showAge"
                                            checked={selectedNode.showAge !== false}
                                            onChange={e => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, showAge: e.target.checked } : n))}
                                        />
                                        <label htmlFor="showAge" className="text-xs opacity-70">Mostra Età</label>
                                    </div>
                                    <div className="text-xs opacity-50">
                                        Età: {selectedNode.deceased && selectedNode.deathDate ? `${calculateAgeAtDeath(selectedNode.birthDate, selectedNode.deathDate)} (al decesso)` : calculateAge(selectedNode.birthDate)}
                                    </div>

                                    <Campo titolo="Genere"><select className="w-full border p-1 rounded bg-transparent theme-border" value={selectedNode.gender} onChange={e => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, gender: e.target.value as Gender } : n))}>
                                        <option value="M" className="text-black">Maschio</option><option value="F" className="text-black">Femmina</option>
                                        {/* "Non specificato" deve esistere come voce: senza, una persona di genere
                                            sconosciuto risultava già "Maschio" nel menu, e sceglierlo non cambiava nulla */}
                                        <option value="Unknown" className="text-black">Non specificato</option>
                                        <option value="TransWoman" className="text-black">Donna Trans (MTF)</option>
                                        <option value="TransMan" className="text-black">Uomo Trans (FTM)</option>
                                        <option value="NonBinary" className="text-black">Non-Binary/Genderqueer</option>
                                        <option value="Pet" className="text-black">Animale</option><option value="Pregnancy" className="text-black">Gravidanza</option><option value="Miscarriage" className="text-black">Aborto Spontaneo</option><option value="Abortion" className="text-black">Aborto Volontario</option><option value="Stillbirth" className="text-black">Morto alla nascita</option>
                                    </select></Campo>

                                    <div className="text-[9px] font-bold uppercase opacity-45 pt-2">Marcatori clinici</div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <button className={`border px-2 py-1 text-xs rounded transition-colors ${selectedNode.deceased ? 'bg-black text-white dark:bg-white dark:text-black' : 'theme-border hover:bg-black/5'}`} onClick={() => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, deceased: !n.deceased } : n))}>Deceduto</button>
                                        <button className={`border px-2 py-1 text-xs rounded transition-colors ${selectedNode.indexPerson ? 'bg-blue-600 text-white' : 'theme-border hover:bg-blue-50'}`} onClick={() => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, indexPerson: !n.indexPerson } : n))}>Pz. Designato</button>
                                        <button className={`border px-2 py-1 text-xs rounded transition-colors ${selectedNode.substanceAbuse ? 'bg-orange-500 text-white' : 'theme-border hover:bg-orange-50'}`} onClick={() => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, substanceAbuse: !n.substanceAbuse } : n))}>Abuso Droghe</button>
                                        <button className={`border px-2 py-1 text-xs rounded transition-colors ${selectedNode.alcoholAbuse ? 'bg-amber-700 text-white' : 'theme-border hover:bg-amber-50'}`} onClick={() => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, alcoholAbuse: !n.alcoholAbuse } : n))}>Abuso Alcol</button>
                                        <button className={`border px-2 py-1 text-xs rounded transition-colors ${selectedNode.mentalIssue ? 'bg-purple-500 text-white' : 'theme-border hover:bg-purple-50'}`} onClick={() => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, mentalIssue: !n.mentalIssue } : n))}>Problema Psi.</button>
                                        <button className={`border px-2 py-1 text-xs rounded transition-colors ${selectedNode.gayLesbian ? 'bg-pink-500 text-white' : 'theme-border hover:bg-pink-50'}`} onClick={() => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, gayLesbian: !n.gayLesbian } : n))}>Omosessuale</button>
                                        <button className={`border px-2 py-1 text-xs rounded transition-colors ${selectedNode.behavioralAddiction ? 'bg-teal-500 text-white' : 'theme-border hover:bg-teal-50'}`} onClick={() => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, behavioralAddiction: !n.behavioralAddiction } : n))}>Dip. Comport.</button>
                                        <button className={`border px-2 py-1 text-xs rounded transition-colors ${selectedNode.eatingDisorder ? 'bg-rose-600 text-white' : 'theme-border hover:bg-rose-50'}`} onClick={() => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, eatingDisorder: !n.eatingDisorder } : n))}>Dist. Alimentare</button>
                                        <button className={`border px-2 py-1 text-xs rounded transition-colors ${selectedNode.institutionalized ? 'bg-slate-600 text-white' : 'theme-border hover:bg-slate-100'}`} onClick={() => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, institutionalized: !n.institutionalized } : n))}>Istituzionaliz.</button>
                                        <button className={`border px-2 py-1 text-xs rounded transition-colors ${selectedNode.donorConceived ? 'bg-indigo-500 text-white' : 'theme-border hover:bg-indigo-50'}`} onClick={() => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, donorConceived: !n.donorConceived } : n))}>PMA/Donaz.</button>
                                        <button className={`border px-2 py-1 text-xs rounded transition-colors ${selectedNode.physicalIssue ? 'bg-cyan-600 text-white' : 'theme-border hover:bg-cyan-50'}`} onClick={() => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, physicalIssue: !n.physicalIssue } : n))}>Problema Fisico</button>
                                        <button className={`border px-2 py-1 text-xs rounded transition-colors ${selectedNode.recovery ? 'bg-green-600 text-white' : 'theme-border hover:bg-green-50'}`} onClick={() => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, recovery: !n.recovery } : n))}>In Recovery</button>
                                        <button className={`border px-2 py-1 text-xs rounded transition-colors ${selectedNode.disability ? 'bg-teal-600 text-white' : 'theme-border hover:bg-teal-50'}`} onClick={() => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, disability: !n.disability } : n))}>Disabilità</button>
                                    </div>

                                    <div className="text-[9px] font-bold uppercase opacity-45 pt-2">Diario clinico</div>
                                    <NotesPanel notes={selectedNode.notes} onChange={newNotes => updateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, notes: newNotes } : n))} />

                                    <button onClick={() => {
                                        // Conferma che NOMINA la persona e il danno collaterale: prima
                                        // cancellava persona + relazioni senza chiedere nulla, mentre il
                                        // tasto Canc sulla stessa persona chiedeva conferma.
                                        const rel = edges.filter(e => selectedNodeIds.includes(e.fromId) || selectedNodeIds.includes(e.toId)).length;
                                        const nomi = nodes.filter(n => selectedNodeIds.includes(n.id)).map(n => n.name).join(', ');
                                        if (!confirm(`Eliminare ${nomi}${rel ? ` e le sue ${rel} relazioni` : ''}? Puoi annullare con Ctrl+Z.`)) return;
                                        updateAll(nodes.filter(n => !selectedNodeIds.includes(n.id)), edges.filter(e => !selectedNodeIds.includes(e.fromId) && !selectedNodeIds.includes(e.toId)), groups); setSelectedNodeIds([]);
                                    }} className="w-full bg-red-100 text-red-600 py-2 rounded text-xs hover:bg-red-200 mt-4 flex items-center justify-center gap-2"><Trash2 size={14} /> Elimina Persona</button>
                                </div>
                            )}

                            {/* 2. PROPRIETÀ ARCO (RELAZIONE) */}
                            {selectedEdge && (
                                <div className="space-y-3 animate-in fade-in slide-in-from-right-4 duration-200">
                                    {/* SLIDER ANCORAGGIO */}
                                    {groups.some(g => g.id === selectedEdge.fromId) && (
                                        <div className="pt-2 border-t theme-border">
                                            <div className="flex justify-between text-xs mb-1 opacity-70"><span>Punto di Partenza</span><span>{Math.round((selectedEdge.fromAnchor ?? 0) * 100)}%</span></div>
                                            <input
                                                type="range" min="0" max="100" step="1"
                                                className="w-full h-1 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-[var(--theme-accent)]"
                                                value={(selectedEdge.fromAnchor ?? -1) === -1 ? 0 : (selectedEdge.fromAnchor! * 100)}
                                                onChange={(e) => {
                                                    const val = parseInt(e.target.value) / 100;
                                                    updateEdges(prev => prev.map(ed => ed.id === selectedEdge.id ? { ...ed, fromAnchor: val } : ed));
                                                }}
                                            />
                                            <button onClick={() => updateEdges(prev => prev.map(ed => ed.id === selectedEdge.id ? { ...ed, fromAnchor: undefined } : ed))} className="text-[10px] text-blue-500 hover:underline mt-1">Reset Automatico</button>
                                        </div>
                                    )}

                                    {groups.some(g => g.id === selectedEdge.toId) && (
                                        <div className="pt-2 border-t theme-border">
                                            <div className="flex justify-between text-xs mb-1 opacity-70"><span>Punto di Arrivo</span><span>{Math.round((selectedEdge.toAnchor ?? 0) * 100)}%</span></div>
                                            <input
                                                type="range" min="0" max="100" step="1"
                                                className="w-full h-1 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-[var(--theme-accent)]"
                                                value={(selectedEdge.toAnchor ?? -1) === -1 ? 0 : (selectedEdge.toAnchor! * 100)}
                                                onChange={(e) => {
                                                    const val = parseInt(e.target.value) / 100;
                                                    updateEdges(prev => prev.map(ed => ed.id === selectedEdge.id ? { ...ed, toAnchor: val } : ed));
                                                }}
                                            />
                                            <button onClick={() => updateEdges(prev => prev.map(ed => ed.id === selectedEdge.id ? { ...ed, toAnchor: undefined } : ed))} className="text-[10px] text-blue-500 hover:underline mt-1">Reset Automatico</button>
                                        </div>
                                    )}

                                    <label className="text-xs opacity-50 font-bold block">Tipo Relazione</label>
                                    <RelationshipSelector value={selectedEdge.type} darkMode={darkMode} onChange={(t: string) => {
                                        const conf = BASE_REL_CONFIG[t] || {};
                                        updateEdges(prev => prev.map(ed => selectedEdgeIds.includes(ed.id) ? { ...ed, type: t, color: conf.color, lineStyle: conf.lineStyle } : ed));
                                    }} className="text-black" />

                                    {isFreeRelation(selectedEdge.type) && (
                                        <div className="text-[11px] rounded-lg p-2 border theme-border" style={{ color: currentTheme.colors.textMuted }}>
                                            {(selectedEdge.waypoints?.length || 0) > 0
                                                ? <div className="flex items-center justify-between gap-2">
                                                    <span>{selectedEdge.waypoints!.length === 1 ? '1 punto intermedio' : `${selectedEdge.waypoints!.length} punti intermedi`} · doppio clic su un punto per toglierlo</span>
                                                    <button onClick={() => updateEdges(prev => prev.map(ed => selectedEdgeIds.includes(ed.id) ? { ...ed, waypoints: undefined } : ed))}
                                                        className="shrink-0 px-2 py-1 rounded border theme-border theme-hover font-semibold" style={{ color: currentTheme.colors.accent }}>Raddrizza</button>
                                                </div>
                                                : <span>Per far girare la linea attorno all'albero, trascina uno dei <b>+</b> che compaiono a metà della linea.</span>}
                                        </div>
                                    )}

                                    <Campo titolo="Etichetta"><input className="w-full border p-1 rounded bg-transparent theme-border" value={selectedEdge.label} onChange={e => updateEdges(prev => prev.map(ed => selectedEdgeIds.includes(ed.id) ? { ...ed, label: e.target.value } : ed))} placeholder="" /></Campo>
                                    <Campo titolo="Inizio relazione"><input className="w-full border p-1 rounded bg-transparent theme-border" value={selectedEdge.startDate || ''} onChange={e => updateEdges(prev => prev.map(ed => selectedEdgeIds.includes(ed.id) ? { ...ed, startDate: e.target.value } : ed))} placeholder="data o anno" title="Usata dal layout C&M per ordinare cronologicamente i matrimoni multipli" /></Campo>

                                    <NotesPanel notes={selectedEdge.notes} onChange={newNotes => updateEdges(prev => prev.map(ed => selectedEdgeIds.includes(ed.id) ? { ...ed, notes: newNotes } : ed))} />

                                    <button onClick={() => { updateEdges(edges.filter(e => !selectedEdgeIds.includes(e.id))); setSelectedEdgeIds([]); }} className="w-full bg-red-100 text-red-600 py-2 rounded text-xs hover:bg-red-200 mt-4 flex items-center justify-center gap-2"><Trash2 size={14} /> Elimina Relazione</button>
                                </div>
                            )}

                            {/* 3. PROPRIETÀ GRUPPO */}
                            {selectedGroup && (
                                <div className="space-y-3 animate-in fade-in slide-in-from-right-4 duration-200">
                                    {bottoneCiclo({ memberIds: selectedGroup.memberIds, groupId: selectedGroup.id })}
                                    <label className="text-xs opacity-50 font-bold">Tipo Gruppo</label>
                                    <select className="w-full p-2 rounded border bg-transparent theme-border" value={selectedGroup.type} onChange={e => updateGroups(groups.map(g => g.id === selectedGroup.id ? { ...g, type: e.target.value as NodeGroup['type'], ...(e.target.value === 'circumplex' && !g.circumplex ? { circumplex: { ...VALORI_INIZIALI } } : {}) } : g))}>
                                        <option value="household" className="text-black">Household</option><option value="subsystem" className="text-black">Sottosistema</option><option value="circumplex" className="text-black">Circonflesso di Olson</option>
                                    </select>

                                    {selectedGroup.type === 'circumplex' && (() => {
                                        const cv: CircumplexValues & { date?: string } = selectedGroup.circumplex ?? VALORI_INIZIALI;
                                        const tipo = tipoSistema(cv);
                                        const base = tipo.key === 'bilanciato' ? '#16a34a' : tipo.key === 'medio' ? '#d97706' : '#dc2626';
                                        const cursori: { k: 'cohesion' | 'flexibility'; titolo: string; liv: string }[] = [
                                            { k: 'cohesion', titolo: 'Coesione', liv: livelloCoesione(cv.cohesion).label },
                                            { k: 'flexibility', titolo: 'Flessibilità', liv: livelloFlessibilita(cv.flexibility).label },
                                        ];
                                        return (
                                            <div className="space-y-2 pt-1">
                                                <div className="text-[9px] font-bold uppercase opacity-45">Circonflesso di Olson</div>
                                                <div className="flex justify-center">
                                                    <CircumplexChart valori={cv} size={240} colori={circColori} onChange={v => setCircumplex(selectedGroup.id, v)} />
                                                </div>
                                                {cursori.map(c => (
                                                    <Campo key={c.k} titolo={c.titolo}>
                                                        <div className="flex items-center gap-2">
                                                            <input type="range" min={0} max={100} step={1} className="flex-1 min-w-0" value={clamp100(cv[c.k])}
                                                                onChange={e => setCircumplex(selectedGroup.id, { [c.k]: clamp100(Number(e.target.value)) })} />
                                                            <span className="text-[10px] tabular-nums w-7 text-right">{clamp100(cv[c.k])}</span>
                                                        </div>
                                                        <span className="block text-[10px] opacity-60 mt-0.5">{c.liv}</span>
                                                    </Campo>
                                                ))}
                                                <div className="text-xs font-bold text-center rounded py-1 border" style={{ color: tinta(base), borderColor: tinta(base), background: `color-mix(in srgb, ${tinta(base)} 12%, transparent)` }}>{tipo.label}</div>
                                                <Campo titolo="Data valutazione">
                                                    <input type="date" className="w-full border p-1 rounded bg-transparent theme-border" value={cv.date || ''} onChange={e => setCircumplex(selectedGroup.id, { date: e.target.value || undefined })} />
                                                </Campo>
                                                <div className="flex items-center gap-2">
                                                    <input type="checkbox" id="circHidden" checked={!!selectedGroup.hidden}
                                                        onChange={e => updateGroups(groups.map(g => g.id === selectedGroup.id ? { ...g, hidden: e.target.checked } : g))} />
                                                    <label htmlFor="circHidden" className="text-xs">Nascondi nel disegno</label>
                                                </div>
                                                <div className="flex items-center gap-2 text-xs">
                                                    <span className="opacity-70">Esporta diagramma:</span>
                                                    <button type="button" className="px-2 py-0.5 rounded border theme-border theme-hover" onClick={() => esportaCircumplex(selectedGroup.id, 'png')}>PNG</button>
                                                    <button type="button" className="px-2 py-0.5 rounded border theme-border theme-hover" onClick={() => esportaCircumplex(selectedGroup.id, 'svg')}>SVG</button>
                                                </div>
                                                {selectedGroup.glyphPos && (
                                                    <button type="button" className="text-xs underline opacity-80 hover:opacity-100"
                                                        onClick={() => updateGroups(groups.map(g => g.id === selectedGroup.id ? { ...g, glyphPos: undefined } : g))}>Riposiziona icona</button>
                                                )}
                                            </div>
                                        );
                                    })()}

                                    <button
                                        onClick={() => setEditingGroupId(selectedGroup.id)}
                                        className={`w-full py-2 rounded text-xs font-bold flex items-center justify-center gap-2 transition-colors border ${editingGroupId === selectedGroup.id ? 'bg-green-100 text-green-700 border-green-300' : 'bg-blue-50 text-blue-600 border-blue-200 hover:bg-blue-100'}`}
                                    >
                                        {editingGroupId === selectedGroup.id ? <Check size={14} /> : <Edit3 size={14} />}
                                        {editingGroupId === selectedGroup.id ? 'Fine Modifica Membri' : 'Modifica Membri'}
                                    </button>
                                    {editingGroupId === selectedGroup.id && (
                                        <div className="text-[10px] opacity-70 text-center bg-yellow-50 dark:bg-yellow-900/10 p-2 rounded text-yellow-800 dark:text-yellow-200 border border-yellow-200 dark:border-yellow-800">
                                            <Info size={10} className="inline mr-1" /> Clicca sulle persone nel grafico per aggiungerle o rimuoverle dal gruppo.
                                        </div>
                                    )}

                                    <div className="flex items-center gap-2 mb-2 pt-2 border-t theme-border">
                                        <input
                                            type="checkbox"
                                            id="showLabel"
                                            checked={selectedGroup.showLabel !== false}
                                            onChange={e => updateGroups(groups.map(g => g.id === selectedGroup.id ? { ...g, showLabel: e.target.checked } : g))}
                                        />
                                        <label htmlFor="showLabel" className="text-xs">Mostra Etichetta</label>
                                    </div>
                                    <input className="w-full border p-1 rounded bg-transparent theme-border" value={selectedGroup.label} onChange={e => updateGroups(groups.map(g => g.id === selectedGroup.id ? { ...g, label: e.target.value } : g))} placeholder="Etichetta Gruppo" />

                                    <div className="border theme-border rounded p-2 bg-black/5 dark:bg-white/5">
                                        <PalettePicker
                                            value={selectedGroup.color}
                                            onChange={(c) => updateGroups(groups.map(g => g.id === selectedGroup.id ? { ...g, color: c } : g))}
                                        />
                                    </div>

                                    <NotesPanel notes={selectedGroup.notes} onChange={newNotes => updateGroups(groups.map(g => g.id === selectedGroup.id ? { ...g, notes: newNotes } : g))} />

                                    <button onClick={() => { updateGroups(groups.filter(g => g.id !== selectedGroup.id)); setSelectedGroupIds([]); }} className="w-full bg-red-100 text-red-600 py-2 rounded text-xs hover:bg-red-200 mt-4 flex items-center justify-center gap-2"><Trash2 size={14} /> Elimina Gruppo</button>
                                </div>
                            )}

                            {/* 4. PROPRIETÀ STICKY NOTE (ORA NELLA SIDEBAR!) */}
                            {selectedNoteIds.length === 1 && (() => {
                                const note = stickyNotes.find(n => n.id === selectedNoteIds[0]);
                                if (!note) return null;

                                return (
                                    <StickyNotePropertiesPanel
                                        note={note}
                                        onUpdate={(updates) => {
                                            setStickyNotes(prev => prev.map(n => n.id === note.id ? { ...n, ...updates } : n));
                                        }}
                                        onDelete={() => {
                                            if (confirm("Eliminare questa nota?")) {
                                                const newNotes = stickyNotes.filter(n => n.id !== note.id);
                                                updateAllWithNotes(nodes, edges, groups, newNotes);
                                                setSelectedNoteIds([]);
                                            }
                                        }}
                                    />
                                );
                            })()}

                        </div>
                    </div>
                )}
                {contextMenu && (
                    <div
                        className="fixed z-[9999] flex flex-col gap-2 p-3 rounded-xl shadow-2xl theme-panel theme-border border animate-in fade-in zoom-in duration-200"
                        style={{
                            left: contextMenu.x - 75, // Centraggio ricalcolato per 3 bottoni
                            top: contextMenu.y - 100
                        }}
                    >
                        <div className="text-[10px] font-bold opacity-50 text-center uppercase mb-1">Aggiungi</div>

                        <div className="flex gap-3 justify-center">
                            {/* Maschio */}
                            <button
                                onClick={() => { addNodeAtPos('M', contextMenu.gx, contextMenu.gy); setContextMenu(null); }}
                                className="flex flex-col items-center gap-1 p-2 rounded hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors"
                            >
                                <div className="w-10 h-10 rounded shadow-sm border theme-border bg-white dark:bg-gray-800 flex items-center justify-center">
                                    <Square size={20} className="text-black dark:text-white" />
                                </div>
                                <span className="text-xs font-bold">M</span>
                            </button>

                            {/* Femmina */}
                            <button
                                onClick={() => { addNodeAtPos('F', contextMenu.gx, contextMenu.gy); setContextMenu(null); }}
                                className="flex flex-col items-center gap-1 p-2 rounded hover:bg-pink-50 dark:hover:bg-pink-900/30 transition-colors"
                            >
                                <div className="w-10 h-10 rounded-full shadow-sm border theme-border bg-white dark:bg-gray-800 flex items-center justify-center">
                                    <Circle size={20} className="text-black dark:text-white" />
                                </div>
                                <span className="text-xs font-bold">F</span>
                            </button>

                            {/* --- NUOVO: STICKY NOTE --- */}
                            <button
                                onClick={() => { addStickyNoteAtCursor(contextMenu.gx, contextMenu.gy); setContextMenu(null); }}
                                className="flex flex-col items-center gap-1 p-2 rounded hover:bg-yellow-50 dark:hover:bg-yellow-900/30 transition-colors"
                            >
                                <div className="w-10 h-10 rounded shadow-sm border theme-border bg-white dark:bg-gray-800 flex items-center justify-center">
                                    <StickyNote size={20} className="text-yellow-500" />
                                </div>
                                <span className="text-xs font-bold">Nota</span>
                            </button>
                        </div>

                        {/* Freccina decorativa sotto */}
                        <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 w-3 h-3 bg-inherit border-b border-r theme-border rotate-45 transform"></div>

                        {/* Overlay trasparente per chiudere cliccando fuori */}
                        <div className="fixed inset-0 z-[-1]" onClick={() => setContextMenu(null)}></div>
                    </div>
                )}
            </div> {/* Chiusura Main Flex Container */}

        </div> /* Chiusura Root App Container */
    );
}
