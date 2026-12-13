/**
 * Skill Model Router
 *
 * Automatically switches the active model and thinking level when a skill or
 * prompt template is invoked. Unmapped invocations use the `default` entry;
 * per-skill mappings override it. Configure preferences in .pi/skill-models.json.
 *
 * Triggers on:
 *   /skill:name        → skill invocation
 *   /prompt-name       → prompt template invocation
 *   successful read   → registered, mapped skill or prompt file
 *
 * Read-triggered switches apply at turn_end, before the next model response.
 * When a batch reads multiple mapped resources, the last successful read in
 * assistant call order wins (not whichever parallel read finishes last).
 * Reads never use the default. Reading a specifically mapped skill for
 * inspection also counts as activation; invoke the desired role again afterward.
 *
 * Config file: .pi/skill-models.json (shared, committed)
 * Personal override: .pi/skill-models.local.json (gitignored, optional) — entries
 * here win over the shared file, so you can point skills at models only you have.
 * If a mapped model isn't found or you have no API key for it, the router warns
 * and keeps your current model, so overrides are safe no-ops for other devs.
 */

import { existsSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

interface SkillModelEntry {
  provider: string;
  model: string;
  thinkingLevel?: ReturnType<ExtensionAPI["getThinkingLevel"]>;
}

type SkillModelConfig = Record<string, SkillModelEntry | string>;

function resourcePath(path: string, cwd: string): string {
  const unprefixed = path.startsWith("@") ? path.slice(1) : path;
  const expanded = unprefixed.replace(/^~(?=[/\\\\]|$)/, () => homedir());
  const absolute = resolve(cwd, expanded);
  let canonical: string;
  try {
    canonical = realpathSync(absolute);
  } catch {
    // A resource can disappear between reading it and handling the result.
    canonical = absolute;
  }
  return process.platform === "win32" ? canonical.toLowerCase() : canonical;
}

export default function (pi: ExtensionAPI) {
  let config: SkillModelConfig = {};
  let resourceNames: Map<string, string> | undefined;
  const successfulReads = new Map<string, string>();

  function mapping(name: string, allowDefault: boolean): SkillModelEntry | undefined {
    const entry = config[name] ?? (allowDefault ? config.default : undefined);
    return entry &&
      typeof entry === "object" &&
      typeof entry.provider === "string" &&
      typeof entry.model === "string"
      ? entry
      : undefined;
  }

  function resourceName(path: string, cwd: string): string | undefined {
    if (!resourceNames) {
      resourceNames = new Map();
      for (const command of pi.getCommands()) {
        if (command.source !== "skill" && command.source !== "prompt") continue;
        const name =
          command.source === "skill" ? command.name.slice("skill:".length) : command.name;
        if (name !== "default" && mapping(name, false)) resourceNames.set(resourcePath(command.sourceInfo.path, cwd), name);
      }
    }
    return resourceNames.get(resourcePath(path, cwd));
  }

  function loadConfig(cwd: string): void {
    const configPath = join(cwd, ".pi", "skill-models.json");
    let merged: SkillModelConfig = {};
    if (existsSync(configPath)) {
      try {
        merged = JSON.parse(readFileSync(configPath, "utf-8"));
      } catch (err) {
        console.error(`[skill-model-router] Failed to load skill-models.json: ${err}`);
      }
    }
    // Personal, gitignored override — local entries win over the shared config.
    const localPath = join(cwd, ".pi", "skill-models.local.json");
    if (existsSync(localPath)) {
      try {
        const local = JSON.parse(readFileSync(localPath, "utf-8")) as SkillModelConfig;
        merged = { ...merged, ...local };
      } catch (err) {
        console.error(`[skill-model-router] Failed to load skill-models.local.json: ${err}`);
      }
    }
    config = merged;
    resourceNames = undefined;
    successfulReads.clear();
  }

  pi.on("session_start", async (_event, ctx) => {
    loadConfig(ctx.cwd);
  });

  pi.on("resources_discover", async (_event, ctx) => {
    // Reload config when skills/prompts reload
    loadConfig(ctx.cwd);
  });

  function pinnedModel(ctx: ExtensionContext): SkillModelEntry | undefined {
    const marker = ctx.sessionManager.getBranch().findLast(entry => entry.type === "custom" && entry.customType === "skill-model-pin");
    if (!marker || marker.type !== "custom" || !marker.data || typeof marker.data !== "object") return;
    const data = marker.data as Partial<SkillModelEntry>;
    return typeof data.provider === "string" && typeof data.model === "string" ? data as SkillModelEntry : undefined;
  }

  async function applyMapping(invokedName: string, entry: SkillModelEntry, ctx: ExtensionContext): Promise<void> {
    entry = pinnedModel(ctx) ?? entry;
    const { provider, model, thinkingLevel } = entry;

    // Switch model
    const targetModel = ctx.modelRegistry.find(provider, model);
    if (!targetModel) {
      ctx.ui.notify(
        `[skill-model-router] Model ${provider}/${model} not found for "${invokedName}" — using current model`,
        "warning",
      );
      return;
    }

    const sameModel = ctx.model?.provider === provider && ctx.model.id === model;
    const switched = sameModel || (await pi.setModel(targetModel));
    if (!switched) {
      ctx.ui.notify(
        `[skill-model-router] No API key for ${provider}/${model} — using current model`,
        "warning",
      );
      return;
    }

    const thinkingChanged = thinkingLevel !== undefined && pi.getThinkingLevel() !== thinkingLevel;
    if (thinkingChanged) pi.setThinkingLevel(thinkingLevel);
    if (sameModel && !thinkingChanged) return;

    ctx.ui.notify(
      `${invokedName} → ${provider}/${model}${thinkingLevel ? ` (thinking: ${thinkingLevel})` : ""}`,
      "info",
    );
  }

  pi.on("input", async (event, ctx) => {
    const pin = pinnedModel(ctx);
    if (pin) {
      await applyMapping("session pin", pin, ctx);
      if (ctx.model?.provider !== pin.provider || ctx.model.id !== pin.model ||
          (pin.thinkingLevel !== undefined && pi.getThinkingLevel() !== pin.thinkingLevel)) {
        ctx.ui.notify("Pinned reviewer route unavailable; review did not start. Resume the parent session to retry.", "error");
        return { action: "handled" };
      }
      return { action: "continue" };
    }
    const text = event.text.trim();
    if (!text.startsWith("/")) return { action: "continue" };
    const commandName = text.slice(1).split(/\s/)[0];
    const command = pi.getCommands().find(c => c.name === commandName && (c.source === "skill" || c.source === "prompt"));
    if (command) {
      const name = command.source === "skill" ? command.name.slice("skill:".length) : command.name;
      const entry = mapping(name, true);
      if (entry) {
        successfulReads.clear();
        await applyMapping(name, entry, ctx);
      }
    }
    return { action: "continue" };
  });

  pi.on("turn_start", () => successfulReads.clear());

  pi.on("tool_result", (event, ctx) => {
    if (event.toolName !== "read" || event.isError || typeof event.input.path !== "string") return;
    const name = resourceName(event.input.path, ctx.cwd);
    if (name) successfulReads.set(event.toolCallId, name);
  });

  pi.on("turn_end", async (event, ctx) => {
    let selected: string | undefined;
    // Pi emits final toolResults in assistant call order, even when tools run in parallel.
    for (const result of event.toolResults) {
      const name = successfulReads.get(result.toolCallId);
      if (name && !result.isError) selected = name;
    }
    successfulReads.clear();
    if (selected) {
      const entry = mapping(selected, false);
      if (entry) await applyMapping(selected, entry, ctx);
    }
  });
}
