"use client";

import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { fetchPresets } from "@/lib/api";
import type { CharacterMeta, ModelGroupMeta, VoicePreset } from "@/types";

export interface PresetContextValue {
  presets: VoicePreset[];
  characters: CharacterMeta[];
  modelGroups: ModelGroupMeta[];
  presetsReady: boolean;
  defaultPresetId: string;
  refreshPresets: () => Promise<void>;
  getPresetById: (presetId: string) => VoicePreset | undefined;
  getPresetsByCharacter: (characterId: string) => VoicePreset[];
  getPresetsByModelGroup: (modelGroupId: string) => VoicePreset[];
  getCharacterById: (characterId: string) => CharacterMeta | undefined;
  getModelGroupById: (modelGroupId: string) => ModelGroupMeta | undefined;
  getModelGroupLabel: (modelGroupId: string) => string;
}

export const PresetContext = createContext<PresetContextValue | null>(null);

export function PresetProvider({ children }: { children: ReactNode }) {
  const [presets, setPresets] = useState<VoicePreset[]>([]);
  const [characters, setCharacters] = useState<CharacterMeta[]>([]);
  const [modelGroups, setModelGroups] = useState<ModelGroupMeta[]>([]);
  const [presetsReady, setPresetsReady] = useState(false);

  const loadPresets = useCallback(async (signal?: AbortSignal) => {
    try {
      const data = await fetchPresets({ signal });
      setPresets(data.presets || []);
      setCharacters(data.characters || []);
      setModelGroups(data.model_groups || []);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
      const msg = err instanceof Error ? err.message : String(err);
      console.warn("Presets bootstrap warning:", msg);
    } finally {
      if (!signal?.aborted) {
        setPresetsReady(true);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadPresets(controller.signal);
    return () => controller.abort();
  }, [loadPresets]);

  const presetMap = useMemo(
    () => new Map(presets.map((p) => [p.id, p])),
    [presets]
  );

  const characterMap = useMemo(
    () => new Map(characters.map((c) => [c.id, c])),
    [characters]
  );

  const modelGroupMap = useMemo(
    () => new Map(modelGroups.map((g) => [g.id, g])),
    [modelGroups]
  );

  const getPresetById = useCallback(
    (presetId: string) => presetMap.get(presetId),
    [presetMap]
  );

  const getPresetsByCharacter = useCallback(
    (characterId: string) =>
      presets.filter((preset) => preset.character === characterId),
    [presets]
  );

  const getPresetsByModelGroup = useCallback(
    (modelGroupId: string) =>
      presets.filter((preset) => preset.model_group === modelGroupId),
    [presets]
  );

  const getCharacterById = useCallback(
    (characterId: string) => characterMap.get(characterId),
    [characterMap]
  );

  const getModelGroupById = useCallback(
    (modelGroupId: string) => modelGroupMap.get(modelGroupId),
    [modelGroupMap]
  );

  const getModelGroupLabel = useCallback(
    (modelGroupId: string) =>
      modelGroupMap.get(modelGroupId)?.label ?? modelGroupId,
    [modelGroupMap]
  );

  const defaultPresetId = presets[0]?.id ?? "";

  const value = useMemo<PresetContextValue>(
    () => ({
      presets,
      characters,
      modelGroups,
      presetsReady,
      defaultPresetId,
      refreshPresets: () => loadPresets(),
      getPresetById,
      getPresetsByCharacter,
      getPresetsByModelGroup,
      getCharacterById,
      getModelGroupById,
      getModelGroupLabel,
    }),
    [
      presets,
      characters,
      modelGroups,
      presetsReady,
      defaultPresetId,
      loadPresets,
      getPresetById,
      getPresetsByCharacter,
      getPresetsByModelGroup,
      getCharacterById,
      getModelGroupById,
      getModelGroupLabel,
    ]
  );

  return (
    <PresetContext.Provider value={value}>{children}</PresetContext.Provider>
  );
}
