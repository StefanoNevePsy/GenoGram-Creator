// --- AUTOSAVE (localStorage + Firestore) ---
// Debounce 1.5s su ogni modifica. Il round-trip JSON rimuove le chiavi con
// valore undefined (Firestore le rifiuta). Il salvataggio locale è quota-safe
// e non blocca mai il sync cloud.

import { useEffect, useRef } from 'react';
import type { MutableRefObject, Dispatch, SetStateAction } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import type { GenNode, RelationEdge, NodeGroup, StickyNoteData, StructuralMap, CustomPreset, LifeCycle } from '../types';
import { saveDraftAndIndex } from '../services/storage';

export type SyncStatus = 'synced' | 'syncing' | 'error' | 'offline';

interface AutosaveDeps {
    view: string;
    currentGenId: string | null;
    metaTitle: string;
    metaCategory: string;
    categoryDef?: unknown;      // la categoria creata da chi usa l'app, se è una di quelle
    nodes: GenNode[]; edges: RelationEdge[]; groups: NodeGroup[];
    stickyNotes: StickyNoteData[]; structuralMaps: StructuralMap[]; lifeCycles: LifeCycle[]; customPresets: CustomPreset[];
    historyIndex: number;
    isRemoteUpdate: MutableRefObject<boolean>;
    user: any; db: any; appId: string; customUser: string;
    setSyncStatus: Dispatch<SetStateAction<SyncStatus>>;
}

export const useAutosave = ({
    categoryDef, view, currentGenId, metaTitle, metaCategory, nodes, edges, groups, stickyNotes, structuralMaps, lifeCycles,
    customPresets, historyIndex, isRemoteUpdate, user, db, appId, customUser, setSyncStatus
}: AutosaveDeps) => {
    // salvataggio in attesa del debounce, da fare subito se si lascia l'editor
    const inSospeso = useRef<(() => void) | null>(null);
    const cicliVisti = useRef(lifeCycles);
    useEffect(() => {
        const cicliNuovi = cicliVisti.current !== lifeCycles;
        cicliVisti.current = lifeCycles;
        if (!currentGenId) return;
        // Uscendo dall'editor non si perde l'ultima cosa scritta: il timer qui
        // sotto viene annullato, e il pannello del ciclo di vita salva la sua
        // bozza proprio mentre si chiude.
        const uscita = view !== 'editor';
        if (uscita && !cicliNuovi) { inSospeso.current?.(); inSospeso.current = null; return; }

        // Non salvare grafi vuoti al primo avvio
        if (nodes.length === 0 && edges.length === 0 && lifeCycles.length === 0 && historyIndex <= 0) return;

        // Se è un aggiornamento remoto, non ri-salvare (evita loop)
        if (isRemoteUpdate.current) {
            isRemoteUpdate.current = false;
            return;
        }

        const salva = async () => {
            inSospeso.current = null;
            const dataToSave = {
                id: currentGenId,
                title: metaTitle,
                category: metaCategory,
                ...(categoryDef ? { categoryDef } : {}),
                lastModified: Date.now(),
                data: { nodes, edges, groups, presets: customPresets, stickyNotes, structuralMaps, lifeCycles }
            };
            const serialized = JSON.stringify(dataToSave);
            const sanitized = JSON.parse(serialized);

            saveDraftAndIndex({ id: currentGenId, title: metaTitle, category: metaCategory, lastModified: dataToSave.lastModified }, serialized);

            if (user && db) {
                const pathPart = customUser ? customUser : user.uid;
                if (!pathPart) { setSyncStatus('error'); return; }

                setSyncStatus('syncing');
                try {
                    const docRef = doc(db, 'artifacts', appId, 'users', pathPart, 'genograms', currentGenId);
                    await setDoc(docRef, sanitized, { merge: true });
                    setSyncStatus('synced');
                } catch (err) {
                    console.error("Errore Salvataggio:", err);
                    setSyncStatus('error');
                }
            } else {
                setSyncStatus('offline');
            }
        };

        if (uscita) { salva(); return; }
        inSospeso.current = salva;
        const timer = setTimeout(salva, 1500);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [nodes, edges, groups, stickyNotes, structuralMaps, lifeCycles, metaTitle, metaCategory, customPresets, customUser, user, db, view, currentGenId]);
};
