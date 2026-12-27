const VERSION = '0.1.4';
const SCHEMA = 'domistika.site-tools.v1';
const INSTALL_FLAG = '__domistikaWebMcpSiteToolsV0929Installed';
const MAX_SEARCH_RESULTS = 20;
const MAX_STROKE_POINTS = 1024;
const MAX_ARTIFACT_STROKES = 16;
const MAX_ARTIFACT_POINTS = 256;

const freeze = (value) => {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.freeze(value);
  Object.values(value).forEach(freeze);
  return value;
};

function modelContextFor(doc = globalThis.document, nav = globalThis.navigator) {
  if (doc?.modelContext?.registerTool) return doc.modelContext;
  if (nav?.modelContext?.registerTool) return nav.modelContext;
  return null;
}

function requireApi(api = globalThis.window?.Domistika) {
  if (!api?.schema || api.schema !== 'domistika.sdk.v1') {
    throw new Error('DOMISTIKA_SITE_TOOLS_SDK_UNAVAILABLE');
  }
  return api;
}

function requireReady(api) {
  if (!api.ready?.()) throw new Error('DOMISTIKA_SITE_TOOLS_STUDIO_NOT_READY');
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, Number(value)));
}

function cleanString(value, max = 160) {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().replace(/\s+/g, ' ').slice(0, max);
}

function safeJson(value) {
  const seen = new WeakSet();
  return JSON.stringify(value, (key, item) => {
    if (typeof item === 'string' && /^data:[^,]+;base64,/i.test(item)) {
      return '[omitted data URL]';
    }
    if (typeof Blob !== 'undefined' && item instanceof Blob) {
      return { type: item.type || 'application/octet-stream', bytes: item.size };
    }
    if (item && typeof item === 'object') {
      if (seen.has(item)) return '[circular]';
      seen.add(item);
    }
    return item;
  });
}

function ok(data = {}) {
  return safeJson({ ok: true, ...data });
}

function slimCapabilities(api) {
  const caps = api.capabilities();
  return {
    schema: caps.schema,
    sdkVersion: caps.sdkVersion,
    appVersion: caps.appVersion,
    ready: caps.ready,
    tools: [...(caps.tools || [])],
    drawTools: [...(caps.drawTools || [])],
    layerRoles: [...(caps.layerRoles || [])],
    commandCount: Array.isArray(caps.commands) ? caps.commands.length : 0,
    spiro: caps.spiro,
    colors: caps.colors,
    motion: caps.motion,
    capture: caps.capture,
    playground: caps.playground,
    symmetryRecipes: caps.symmetryRecipes,
    art: caps.art,
    bridge: caps.bridge,
  };
}

function slimState(api) {
  const canvas = api.canvas.info();
  const layers = api.layers.list();
  return {
    canvas,
    color: api.colors.current(),
    tool: api.tool.get(),
    layers,
    motion: api.motion.state(),
    playground: api.playground.state(),
  };
}

function normalizedPoints(points) {
  if (!Array.isArray(points) || points.length < 2 || points.length > MAX_STROKE_POINTS) {
    throw new Error('DOMISTIKA_SITE_TOOLS_STROKE_POINTS_INVALID');
  }
  return points.map((point) => {
    const x = Number(point?.x);
    const y = Number(point?.y);
    const p = point?.p == null ? 1 : Number(point.p);
    if (![x, y, p].every(Number.isFinite)) {
      throw new Error('DOMISTIKA_SITE_TOOLS_STROKE_POINT_INVALID');
    }
    return { x, y, p: clamp(p, 0.08, 1) };
  });
}

function normalizedArtifactStrokes(strokes) {
  if (strokes == null) return undefined;
  if (!Array.isArray(strokes) || strokes.length < 1 || strokes.length > MAX_ARTIFACT_STROKES) {
    throw new Error('DOMISTIKA_SITE_TOOLS_RECIPE_ARTIFACT_STROKES_INVALID');
  }
  return strokes.map((stroke) => {
    const points = Array.isArray(stroke?.points) ? stroke.points : [];
    if (points.length < 2 || points.length > MAX_ARTIFACT_POINTS) {
      throw new Error('DOMISTIKA_SITE_TOOLS_RECIPE_ARTIFACT_POINTS_INVALID');
    }
    const normalized = { points: normalizedPoints(points) };
    for (const key of ['tool', 'color']) {
      if (stroke?.[key] != null) normalized[key] = cleanString(stroke[key], 80);
    }
    for (const key of ['size', 'opacity', 'smoothing']) {
      if (stroke?.[key] != null) normalized[key] = Number(stroke[key]);
    }
    return normalized;
  });
}

// Native WebMCP hints plus MCP compatibility metadata; hints never grant permission.
// Classify each tool by its most consequential supported path, not its default input.
function makeTools(api) {
  return [
    {
      name: 'domistika_get_capabilities',
      title: 'Get Domistika capabilities',
      description: 'Read the live Domistika stable-SDK capabilities. Use this before choosing tools or commands. This does not modify the artwork.',
      inputSchema: { type: 'object', properties: {}, required: [], additionalProperties: false },
      annotations: { readOnlyHint: true, untrustedContentHint: true, consequentialHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      execute: async () => ok({ capabilities: slimCapabilities(api) }),
    },
    {
      name: 'domistika_search_commands',
      title: 'Search Domistika commands',
      description: 'Search Domistika’s live semantic command catalog by intent. Returns command IDs that may then be executed through domistika_execute_command.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', minLength: 1, maxLength: 120, description: 'Intent or feature to search for, such as portal, color, motion record, or return artwork.' },
          limit: { type: 'integer', minimum: 1, maximum: MAX_SEARCH_RESULTS, default: 8, description: 'Maximum number of catalog matches to return.' },
        },
        required: ['query'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, untrustedContentHint: true, consequentialHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      execute: async ({ query, limit = 8 }) => {
        const results = api.commands.search(cleanString(query, 120), clamp(limit, 1, MAX_SEARCH_RESULTS));
        return ok({ results });
      },
    },
    {
      name: 'domistika_get_state',
      title: 'Get Domistika canvas state',
      description: 'Read the current canvas, drawing color, selected tool, layer metadata, Motion state, and Playground state. This does not return raw pixels.',
      inputSchema: { type: 'object', properties: {}, required: [], additionalProperties: false },
      annotations: { readOnlyHint: true, untrustedContentHint: true, consequentialHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      execute: async () => {
        requireReady(api);
        return ok({ state: slimState(api) });
      },
    },
    {
      name: 'domistika_draw_stroke',
      title: 'Draw a bounded stroke',
      description: 'Draw a bounded semantic stroke on the active Domistika layer through the stable SDK. This modifies the current artwork and is intended for deliberate drawing actions.',
      inputSchema: {
        type: 'object',
        properties: {
          points: {
            type: 'array',
            description: 'Ordered bounded stroke points with x, y and optional pressure.',
            minItems: 2,
            maxItems: MAX_STROKE_POINTS,
            items: {
              type: 'object',
              properties: {
                x: { type: 'number', description: 'Horizontal coordinate in the selected coordinate space.' },
                y: { type: 'number', description: 'Vertical coordinate in the selected coordinate space.' },
                p: { type: 'number', minimum: 0.08, maximum: 1, description: 'Normalized pen pressure from 0.08 to 1.' },
              },
              required: ['x', 'y'],
              additionalProperties: false,
            },
          },
          tool: { type: 'string', enum: ['pencil', 'ink', 'marker', 'airbrush', 'eraser'], description: 'Supported drawing tool; eraser removes existing pixels.' },
          color: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$', description: 'Six-digit hexadecimal drawing color.' },
          size: { type: 'number', minimum: 1, maximum: 240, description: 'Brush size within the declared limits.' },
          opacity: { type: 'number', minimum: 0.01, maximum: 1, description: 'Stroke or form opacity from 0.01 to 1.' },
          smoothing: { type: 'number', minimum: 0, maximum: 100, description: 'Stroke smoothing amount within the declared limits.' },
          symmetry: { type: 'string', maxLength: 64, description: 'Symmetry mode or recipe identifier.' },
          space: { type: 'string', enum: ['normalized', 'canvas'], default: 'normalized', description: 'Interpret coordinates as normalized values or canvas pixels.' },
        },
        required: ['points'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true, consequentialHint: true, destructiveHint: true, idempotentHint: false, openWorldHint: false },
      execute: async (input, { signal } = {}) => {
        requireReady(api);
        if (signal?.aborted) throw new DOMException('Tool execution cancelled', 'AbortError');
        const options = {
          space: input.space || 'normalized',
          message: 'WebMCP site-tool stroke',
        };
        for (const key of ['tool', 'color', 'size', 'opacity', 'smoothing', 'symmetry']) {
          if (input[key] != null) options[key] = input[key];
        }
        const result = api.stroke(normalizedPoints(input.points), options);
        return ok({ result });
      },
    },
    {
      name: 'domistika_draw_recipe_artifact',
      title: 'Draw Domistika recipe artifact',
      description: 'Create a complete symmetry-recipe artwork through one bounded Domistika SDK action. Prefer a built-in preset for efficient browser-agent drawing; custom formula and stroke sets are also supported.',
      inputSchema: {
        type: 'object',
        properties: {
          preset: { type: 'string', enum: ['portal-bloom', 'counterspin-flower', 'gear-halo', 'fracture-iris'], description: 'Existing recipe artifact or Spiro preset identifier.' },
          recipe: { type: 'string', minLength: 1, maxLength: 80, description: 'Existing symmetry recipe identifier.' },
          formula: { type: 'string', minLength: 1, maxLength: 600, description: 'Custom symmetry formula understood by the stable SDK.' },
          name: { type: 'string', minLength: 1, maxLength: 120, description: 'Name or label for the resulting artwork.' },
          freshCanvas: { type: 'boolean', default: false, description: 'Create a fresh canvas before drawing; may replace existing artwork.' },
          clearFirst: { type: 'boolean', default: false, description: 'Clear the target drawing surface before rendering.' },
          width: { type: 'integer', minimum: 256, maximum: 4096, description: 'Requested canvas width in pixels.' },
          height: { type: 'integer', minimum: 256, maximum: 4096, description: 'Requested canvas height in pixels.' },
          strokes: {
            type: 'array',
            description: 'Optional bounded set of custom recipe artifact strokes.',
            minItems: 1,
            maxItems: MAX_ARTIFACT_STROKES,
            items: {
              type: 'object',
              properties: {
                tool: { type: 'string', enum: ['pencil', 'ink', 'marker', 'airbrush', 'eraser'], description: 'Supported drawing tool; eraser removes existing pixels.' },
                color: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$', description: 'Six-digit hexadecimal drawing color.' },
                size: { type: 'number', minimum: 1, maximum: 180, description: 'Brush size within the declared limits.' },
                opacity: { type: 'number', minimum: 0.01, maximum: 1, description: 'Stroke or form opacity from 0.01 to 1.' },
                smoothing: { type: 'number', minimum: 0, maximum: 95, description: 'Stroke smoothing amount within the declared limits.' },
                points: {
                  type: 'array',
                  description: 'Ordered bounded stroke points with x, y and optional pressure.',
                  minItems: 2,
                  maxItems: MAX_ARTIFACT_POINTS,
                  items: {
                    type: 'object',
                    properties: {
                      x: { type: 'number', minimum: 0, maximum: 1, description: 'Horizontal coordinate in the selected coordinate space.' },
                      y: { type: 'number', minimum: 0, maximum: 1, description: 'Vertical coordinate in the selected coordinate space.' },
                      p: { type: 'number', minimum: 0.08, maximum: 1, description: 'Normalized pen pressure from 0.08 to 1.' },
                    },
                    required: ['x', 'y'],
                    additionalProperties: false,
                  },
                },
              },
              required: ['points'],
              additionalProperties: false,
            },
          },
        },
        required: [],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true, consequentialHint: true, destructiveHint: true, idempotentHint: false, openWorldHint: false },
      execute: async (input = {}, { signal } = {}) => {
        requireReady(api);
        if (signal?.aborted) throw new DOMException('Tool execution cancelled', 'AbortError');
        if (!api.art?.drawRecipeArtifact) throw new Error('DOMISTIKA_SITE_TOOLS_RECIPE_ARTIFACT_UNAVAILABLE');

        const request = {};
        if (input.preset != null) request.preset = cleanString(input.preset, 80);
        if (input.recipe != null) request.recipe = cleanString(input.recipe, 80);
        if (input.formula != null) request.formula = String(input.formula).trim().slice(0, 600);
        if (input.name != null) request.name = cleanString(input.name, 120);
        if (input.freshCanvas != null) request.freshCanvas = Boolean(input.freshCanvas);
        if (input.clearFirst != null) request.clearFirst = Boolean(input.clearFirst);
        if (input.width != null) request.width = Math.round(clamp(input.width, 256, 4096));
        if (input.height != null) request.height = Math.round(clamp(input.height, 256, 4096));
        if (input.strokes != null) request.strokes = normalizedArtifactStrokes(input.strokes);

        const result = await api.art.drawRecipeArtifact(request);
        return ok({ result });
      },
    },
    {
      name: 'domistika_direct_art',
      title: 'Direct a Domistika artwork',
      description: 'Turn high-level visual intent into a deterministic Domistika art plan, then render it through Symmetry Recipes and Recipe Artifacts. Set previewOnly to inspect the plan without changing the canvas.',
      inputSchema: {
        type: 'object',
        properties: {
          prompt: { type: 'string', maxLength: 500, description: 'High-level visual intent for the art director.' },
          mood: { type: 'string', maxLength: 160, description: 'Optional visual mood or atmosphere.' },
          symmetry: { type: 'string', enum: ['auto', 'mandala', 'kaleido', 'gear', 'vortex', 'counterspin', 'portal', 'flower', 'fracture'], default: 'auto', description: 'Symmetry mode or recipe identifier.' },
          palette: { type: 'string', enum: ['auto', 'electric-dusk', 'solar-forge', 'biolume', 'moon-glass', 'prismatica', 'signal-break', 'orbital'], default: 'auto', description: 'Named art director palette or automatic selection.' },
          colors: {
            type: 'array',
            description: 'Optional custom palette of six-digit hexadecimal colors.',
            minItems: 2,
            maxItems: 8,
            items: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' },
          },
          density: { type: 'number', minimum: 0, maximum: 1, description: 'Normalized drawing density.' },
          complexity: { type: 'number', minimum: 0, maximum: 1, description: 'Normalized visual complexity.' },
          surprise: { type: 'number', minimum: 0, maximum: 1, description: 'Normalized variation level.' },
          seed: { type: 'string', maxLength: 240, description: 'Text seed for deterministic art planning.' },
          name: { type: 'string', maxLength: 120, description: 'Name or label for the resulting artwork.' },
          width: { type: 'integer', minimum: 256, maximum: 4096, description: 'Requested canvas width in pixels.' },
          height: { type: 'integer', minimum: 256, maximum: 4096, description: 'Requested canvas height in pixels.' },
          freshCanvas: { type: 'boolean', default: false, description: 'Create a fresh canvas before drawing; may replace existing artwork.' },
          clearFirst: { type: 'boolean', default: false, description: 'Clear the target drawing surface before rendering.' },
          newLayer: { type: 'boolean', default: true, description: 'Create a new layer rather than drawing on the active layer.' },
          previewOnly: { type: 'boolean', default: false, description: 'Return an art plan without rendering when true.' },
        },
        required: [],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true, consequentialHint: true, destructiveHint: true, idempotentHint: false, openWorldHint: false },
      execute: async (input = {}, { signal } = {}) => {
        requireReady(api);
        if (signal?.aborted) throw new DOMException('Tool execution cancelled', 'AbortError');
        if (!api.art?.direct || !api.art?.plan) throw new Error('DOMISTIKA_SITE_TOOLS_ART_DIRECTOR_UNAVAILABLE');

        const request = {};
        for (const key of ['prompt', 'mood', 'symmetry', 'palette', 'seed', 'name']) {
          if (input[key] != null) request[key] = cleanString(input[key], key === 'prompt' ? 500 : key === 'seed' ? 240 : 160);
        }
        if (Array.isArray(input.colors)) request.colors = input.colors.map((color) => String(color).toLowerCase());
        for (const key of ['density', 'complexity', 'surprise']) {
          if (input[key] != null) request[key] = clamp(input[key], 0, 1);
        }
        for (const key of ['width', 'height']) {
          if (input[key] != null) request[key] = Math.round(clamp(input[key], 256, 4096));
        }
        for (const key of ['freshCanvas', 'clearFirst', 'newLayer']) {
          if (input[key] != null) request[key] = Boolean(input[key]);
        }

        if (input.previewOnly === true) {
          return ok({ preview: true, plan: api.art.plan(request) });
        }

        const result = await api.art.direct(request);
        return ok({ preview: false, result });
      },
    },
    {
      name: 'domistika_set_color',
      title: 'Set Domistika drawing color',
      description: 'Set the live Domistika drawing color using a six-digit HEX value. This changes the active drawing setting but does not paint by itself.',
      inputSchema: {
        type: 'object',
        properties: {
          color: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$', description: 'Six-digit hexadecimal drawing color.' },
        },
        required: ['color'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true, consequentialHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
      execute: async ({ color }) => {
        requireReady(api);
        const result = api.colors.set(String(color).toLowerCase());
        return ok({ color: result });
      },
    },
    {
      name: 'domistika_apply_gradient',
      title: 'Apply Domistika gradient',
      description: 'Apply one of Domistika Color Studio’s real gradient presets to the active layer. Mode behind preserves existing painted pixels; replace replaces the active layer.',
      inputSchema: {
        type: 'object',
        properties: {
          gradientId: { type: 'string', minLength: 1, maxLength: 80, description: 'Existing Color Studio gradient identifier.' },
          mode: { type: 'string', enum: ['behind', 'replace'], default: 'behind', description: 'Behind preserves painted pixels; replace replaces active layer pixels.' },
        },
        required: ['gradientId'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true, consequentialHint: true, destructiveHint: true, idempotentHint: false, openWorldHint: false },
      execute: async ({ gradientId, mode = 'behind' }) => {
        requireReady(api);
        const result = api.colors.applyGradient(cleanString(gradientId, 80), { mode });
        return ok({ result });
      },
    },
    {
      name: 'domistika_place_spiro',
      title: 'Place Domistika Spiro form',
      description: 'Place a bounded Spiro preset through Domistika’s stable SDK on the active layer.',
      inputSchema: {
        type: 'object',
        properties: {
          preset: { type: 'string', minLength: 1, maxLength: 80, description: 'Existing recipe artifact or Spiro preset identifier.' },
          x: { type: 'number', description: 'Horizontal coordinate in the selected coordinate space.' },
          y: { type: 'number', description: 'Vertical coordinate in the selected coordinate space.' },
          space: { type: 'string', enum: ['normalized', 'canvas'], default: 'normalized', description: 'Interpret coordinates as normalized values or canvas pixels.' },
          lineWidth: { type: 'number', minimum: 1, maximum: 80, description: 'Spiro form line width.' },
          opacity: { type: 'number', minimum: 0.01, maximum: 1, description: 'Stroke or form opacity from 0.01 to 1.' },
          scale: { type: 'number', minimum: 0.05, maximum: 8, description: 'Spiro form scale factor.' },
          rotation: { type: 'number', minimum: -3600, maximum: 3600, description: 'Spiro rotation in degrees.' },
        },
        required: ['preset', 'x', 'y'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true, consequentialHint: true, destructiveHint: true, idempotentHint: false, openWorldHint: false },
      execute: async (input) => {
        requireReady(api);
        const options = {
          x: Number(input.x),
          y: Number(input.y),
          space: input.space || 'normalized',
        };
        for (const key of ['lineWidth', 'opacity', 'scale', 'rotation']) {
          if (input[key] != null) options[key] = Number(input[key]);
        }
        const result = api.spiro.place(cleanString(input.preset, 80), options);
        return ok({ result });
      },
    },
    {
      name: 'domistika_set_layer_role',
      title: 'Set Domistika layer role',
      description: 'Assign a semantic role to an existing Domistika layer. Motion behavior is controlled separately through motionPolicy.',
      inputSchema: {
        type: 'object',
        properties: {
          layerId: { type: 'string', minLength: 1, maxLength: 160, description: 'Existing layer identifier returned by canvas state.' },
          role: { type: 'string', enum: ['paint', 'guide', 'type'], description: 'Semantic role for the selected layer.' },
        },
        required: ['layerId', 'role'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true, consequentialHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
      execute: async ({ layerId, role }) => {
        requireReady(api);
        const result = api.layers.role(cleanString(layerId, 160), role);
        return ok({ layerId, role: result });
      },
    },
    {
      name: 'domistika_set_layer_motion_policy',
      title: 'Set Domistika layer motion policy',
      description: 'Control whether an existing layer participates in Kinetic Motion without changing its semantic role.',
      inputSchema: {
        type: 'object',
        properties: {
          layerId: { type: 'string', minLength: 1, maxLength: 160, description: 'Existing layer identifier returned by canvas state.' },
          motionPolicy: { type: 'string', enum: ['inherit', 'animate', 'ignore'], description: 'Motion participation policy for the selected layer.' },
        },
        required: ['layerId', 'motionPolicy'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true, consequentialHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
      execute: async ({ layerId, motionPolicy }) => {
        requireReady(api);
        if (!api.layers?.motionPolicy) throw new Error('DOMISTIKA_SITE_TOOLS_MOTION_POLICY_UNAVAILABLE');
        const result = api.layers.motionPolicy(cleanString(layerId, 160), motionPolicy);
        return ok({ layerId, motionPolicy: result });
      },
    },
    {
      name: 'domistika_transfer_to_auralith',
      title: 'Transfer artwork to Auralith',
      description: 'Create and store a hash-bound Creative Bridge v2 package, replacing the pending local transfer and opening Auralith369 in a new browser tab on success. Protected type and semantic overlay layers are separated from the graded base artwork.',
      inputSchema: { type: 'object', properties: {}, required: [], additionalProperties: false },
      annotations: { readOnlyHint: false, untrustedContentHint: true, consequentialHint: true, destructiveHint: true, idempotentHint: false, openWorldHint: true },
      execute: async () => {
        requireReady(api);
        if (!api.bridge?.auralith?.transfer) throw new Error('DOMISTIKA_SITE_TOOLS_AURALITH_BRIDGE_UNAVAILABLE');
        const result = await api.bridge.auralith.transfer();
        return ok({ transfer: result });
      },
    },
    {
      name: 'domistika_execute_command',
      title: 'Execute Domistika semantic command',
      description: 'Execute one command from the live Domistika command list. Commands can edit artwork, initiate exports or open the Auralith bridge tab; search first for the exact command. They are bounded application actions, not arbitrary JavaScript.',
      inputSchema: {
        type: 'object',
        properties: {
          commandId: { type: 'string', minLength: 1, maxLength: 180, description: 'Exact live command identifier from command search.' },
          args: { type: 'object', additionalProperties: true, default: {}, description: 'Command-specific arguments accepted by the selected bounded SDK command.' },
        },
        required: ['commandId'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true, consequentialHint: true, destructiveHint: true, idempotentHint: false, openWorldHint: true },
      execute: async ({ commandId, args = {} }, { signal } = {}) => {
        requireReady(api);
        if (signal?.aborted) throw new DOMException('Tool execution cancelled', 'AbortError');
        const id = cleanString(commandId, 180);
        if (!api.commands.list().includes(id)) throw new Error('DOMISTIKA_SITE_TOOLS_COMMAND_UNKNOWN');
        const result = await api.commands.execute(id, args && typeof args === 'object' ? args : {});
        return ok({ commandId: id, result });
      },
    },
  ];
}

async function registerTools(modelContext, tools, controller) {
  const registered = [];
  for (const tool of tools) {
    await modelContext.registerTool(tool, { signal: controller.signal });
    registered.push(tool.name);
  }
  return registered;
}

export function createDomistikaSiteTools(api = globalThis.window?.Domistika) {
  return freeze(makeTools(requireApi(api)));
}

export async function installDomistikaSiteTools({
  api = globalThis.window?.Domistika,
  modelContext = modelContextFor(),
} = {}) {
  const stable = requireApi(api);
  if (!modelContext?.registerTool) {
    return freeze({
      version: VERSION,
      schema: SCHEMA,
      available: false,
      registered: Object.freeze([]),
      reason: 'WebMCP modelContext unavailable in this browser',
    });
  }

  const controller = new AbortController();
  const tools = makeTools(stable);
  const registered = await registerTools(modelContext, tools, controller);
  const state = {
    version: VERSION,
    schema: SCHEMA,
    available: true,
    registered: Object.freeze([...registered]),
    stop() {
      controller.abort();
      return true;
    },
  };
  return freeze(state);
}

async function autoInstall() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window[INSTALL_FLAG]) return;
  window[INSTALL_FLAG] = true;

  try {
    const state = await installDomistikaSiteTools();
    window.domistikaSiteToolsV0929 = state;
    window.dispatchEvent(new CustomEvent('domistika:site-tools-ready', {
      detail: {
        version: VERSION,
        schema: SCHEMA,
        available: state.available,
        registered: [...state.registered],
      },
    }));
  } catch (error) {
    window.domistikaSiteToolsV0929 = freeze({
      version: VERSION,
      schema: SCHEMA,
      available: false,
      registered: Object.freeze([]),
      reason: String(error?.message || error),
    });
    console.warn('Domistika WebMCP site tools unavailable', error);
  }
}

autoInstall();

export { VERSION, SCHEMA, MAX_SEARCH_RESULTS, MAX_STROKE_POINTS, MAX_ARTIFACT_STROKES, MAX_ARTIFACT_POINTS, modelContextFor };
