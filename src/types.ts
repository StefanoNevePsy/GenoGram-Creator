export type Gender = 'M' | 'F' | 'Pet' | 'Unknown' | 'Pregnancy' | 'Miscarriage' | 'Abortion' | 'Stillbirth' | 'TransWoman' | 'TransMan' | 'NonBinary';

export interface NoteItem { id: string; text: string; date: string; }
export interface GenNode {
    id: string; x: number; y: number; gender: Gender; name: string; label?: string;
    birthDate: string; deceased: boolean; deathDate?: string; indexPerson: boolean;
    substanceAbuse: boolean; mentalIssue: boolean; physicalIssue: boolean; recovery: boolean;
    alcoholAbuse?: boolean;
    behavioralAddiction?: boolean; eatingDisorder?: boolean; institutionalized?: boolean;
    profession?: string;
    disability?: boolean;       // disabilità
    causeOfDeath?: string;      // causa del decesso
    education?: string;         // titolo di studio
    religion?: string;          // religione / spiritualità
    ethnicity?: string;         // etnia / origine culturale
    birthOrder?: number;        // ordine di nascita esplicito (per fratelli senza data)
    immigrationYear?: string;   // anno di immigrazione/trasferimento
    donorConceived?: boolean;   // nato/a da PMA / donazione
    gayLesbian: boolean;
    showAge?: boolean;
    inAttesa?: boolean;         // creata da una mappa Minuchin, da sistemare nel genogramma (cartiglio)
    notes: NoteItem[];
}
export interface RelationEdge { id: string; fromId: string; toId: string; type: string; startDate?: string; color?: string; lineStyle?: string; decorator?: string; label: string; notes: NoteItem[]; fromAnchor?: number; toAnchor?: number;
    /** punti intermedi del percorso (solo relazioni libere: non coppia, figli, gemelli) */
    waypoints?: { x: number, y: number }[]; }
export interface NodeGroup { id: string; memberIds: string[]; type: 'household' | 'subsystem' | 'circumplex'; label: string; color: string; notes: NoteItem[]; labelPos?: { x: number, y: number }; customPadding?: number; showLabel?: boolean;
    // Valutazione del modello circonflesso di Olson (0–100); `hidden` toglie il gruppo dal disegno senza cancellarlo
    circumplex?: { cohesion: number; flexibility: number; date?: string }; hidden?: boolean;
    // Angolo in alto a sinistra dell'icona del circonflesso (coordinate canvas); assente = posizione automatica
    glyphPos?: { x: number, y: number }; }
export interface CustomPreset { id: string; name: string; type: 'relationship'; config: { color: string; lineStyle: string; renderType: string; decorator: string; } }
export interface GenogramMeta { id: string; title: string; category: string; lastModified: number; data: { nodes: GenNode[]; edges: RelationEdge[]; groups: NodeGroup[]; presets?: CustomPreset[]; stickyNotes?: any[]; structuralMaps?: StructuralMap[]; lifeCycles?: LifeCycle[]; } }
// --- AGGIUNGI SOTTO GLI ALTRI INTERFACE ---
// Modifica l'interfaccia esistente
// --- MAPPE STRUTTURALI (Minuchin) ---
export type MinuchinRelationType = 'alliance' | 'overinvolvement' | 'conflict' | 'coalition' | 'detouring';
export type BoundaryStyle = 'clear' | 'diffuse' | 'rigid' | 'none';
export interface MinuchinRelation { id: string; fromId: string; toId: string; type: MinuchinRelationType; thirdId?: string; }
// segStyles: stile per-segmento (indice sx→dx per orizzontali, alto→basso per
// verticali) quando il confine è spezzato dalle intersezioni con confini
// perpendicolari; assente = usa `style` di base.
export interface VerticalBoundary { id: string; x: number; style: BoundaryStyle; segStyles?: Record<number, BoundaryStyle>; }
export interface HorizontalBoundary { id: string; y: number; style: BoundaryStyle; segStyles?: Record<number, BoundaryStyle>; }
export interface StructuralMap {
    id: string;
    label: string;
    style?: 'grid' | 'minimal';                // minimal = schizzo compatto senza fasce
    memberIds: string[];
    positions: Record<string, { x: number, level: number, y?: number }>; // y libera in stile minimal
    boundaries: Record<number, BoundaryStyle>; // (grid) stile del confine sotto ogni livello
    vBoundaries?: VerticalBoundary[];          // confini verticali tra sottosistemi
    hBoundaries?: HorizontalBoundary[];        // (minimal) confini orizzontali liberi
    relations: MinuchinRelation[];
    notes: NoteItem[];
}

// --- CICLO DI VITA ---
// Elenco cronologico di eventi (data a sinistra, evento a destra) di una persona
// o di più persone. `date` è la forma già normalizzata da utils/lifeDates; `text`
// contiene le persone taggate come `@[Nome](idNodo)`: l'id tiene il legame se la
// persona cambia nome, il nome resta leggibile se la persona viene eliminata.
export interface LifeEvent {
    id: string; date: string; text: string;
    icon?: string;              // categoria scelta a mano (config/lifeEvents); assente = dedotta dal testo, '' = nessuna icona
    color?: string;             // colore scelto a mano; assente = quello della categoria
}
export interface LifeCycle {
    id: string;
    memberIds: string[];        // una sola persona, o una selezione di persone
    groupId?: string;           // se è di un gruppo del genogramma: i membri si leggono dal gruppo
    title?: string;             // titolo scritto a mano; assente = nomi dei membri / etichetta del gruppo
    events: LifeEvent[];
}

export interface StickyNoteData {
    id: string;
    x: number;
    y: number;
    text: string;
    width: number;
    height: number;
    color: string;
    fontFamily: string;
    // NUOVE PROPRIETÀ
    opacity: number;    // 0.1 a 1.0
    textColor: string;
    variant?: 'classic' | 'label';
}

// --- UTILS ---

// --- AGGIORNAMENTO INTERFACCIA ---
export interface ReportOptions {
    onlyPeopleWithNotes: boolean;
    // Sostituiamo showPersonalDetails con le singole voci
    showGender: boolean;          // Genere (M/F)
    showBirthDate: boolean;       // Data di nascita
    showAge: boolean;             // Età calcolata

    showClinical: boolean;
    showGroups: boolean;
    showFamily: boolean;
    showRelations: boolean;
    showNotes: boolean;
    showMaps?: boolean;           // includi le mappe strutturali Minuchin
    showLifeCycles?: boolean;     // includi i cicli di vita
}
