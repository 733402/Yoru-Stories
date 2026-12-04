// Live2D characters are drawn by PixiJS + pixi-live2d-display inside a transparent WebView.
// The runtime scripts are downloaded from your server (content/runtime), like every other asset,
// so they work offline after the first sync.
import { File } from 'expo-file-system';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, WebViewMessageEvent, WebViewProps } from 'react-native-webview';
import { hasAsset, ROOT } from '../assets/localAssets';
import { CharacterDef, ShownChar } from '../story/types';
import { POS_X } from '../ui/theme';

export const LIVE2D_RUNTIME = ['runtime/live2dcubismcore.min.js', 'runtime/pixi.min.js', 'runtime/cubism4.min.js'];

export function live2dAvailable() {
  return LIVE2D_RUNTIME.every(hasAsset);
}

export function usesLive2D(c: CharacterDef | undefined): boolean {
  return !!c?.live2d && hasAsset(c.live2d.model) && live2dAvailable();
}

// The package's class typing collapses to `never` with current TS; describe what we use.
type WebViewHandle = { injectJavaScript: (script: string) => void };
const WV = WebView as unknown as React.ComponentType<WebViewProps & { ref?: React.Ref<WebViewHandle> }>;

const STAGE_HTML = `<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>html,body{margin:0;padding:0;background:transparent;overflow:hidden;width:100%;height:100%}canvas{display:block}</style>
<script src="runtime/live2dcubismcore.min.js"></script>
<script src="runtime/pixi.min.js"></script>
<script src="runtime/cubism4.min.js"></script>
</head><body><script>
function post(m){ try{ window.ReactNativeWebView.postMessage(JSON.stringify(m)); }catch(e){} }
window.onerror = function(msg){ post({type:'error', message:String(msg)}); };
var app = new PIXI.Application({ resizeTo: window, backgroundAlpha: 0, antialias: true, autoDensity: true, resolution: window.devicePixelRatio || 1 });
document.body.appendChild(app.view);
var live = {}; // id -> { model, src, motion, expression, entry }
function layout(e, m){
  var W = window.innerWidth, H = window.innerHeight;
  var base = H * 1.55 / m.internalModel.originalHeight;
  m.scale.set(base * (e.scale || 1));
  m.anchor.set(0.5, 0);
  m.x = W * e.x;
  m.y = H * (0.04 + (e.offsetY || 0));
}
function playMotion(m, name){
  if(!name) return;
  var defs = (m.internalModel.settings && m.internalModel.settings.motions) || {};
  var parts = name.split(':');
  if (defs[parts[0]]) { m.motion(parts[0], parts[1] ? parseInt(parts[1],10) : undefined, 3); return; }
  for (var g in defs) for (var i = 0; i < defs[g].length; i++) {
    var f = defs[g][i].File || defs[g][i].file || '';
    if (f.indexOf(name) >= 0) { m.motion(g, i, 3); return; }
  }
  post({type:'warn', message:'motion not found: '+name});
}
function apply(entry, rec){
  var m = rec.model;
  layout(entry, m);
  if (entry.motion && entry.motion !== rec.motion) playMotion(m, entry.motion);
  if (entry.expression && entry.expression !== rec.expression) { try { m.expression(entry.expression); } catch(e){} }
  rec.motion = entry.motion; rec.expression = entry.expression; rec.entry = entry;
}
window.setScene = function(chars){
  var keep = {};
  chars.forEach(function(entry){
    keep[entry.id] = true;
    var rec = live[entry.id];
    if (rec && rec.src === entry.model) { apply(entry, rec); return; }
    if (rec) { app.stage.removeChild(rec.model); rec.model.destroy(); }
    var r = { src: entry.model, model: null };
    live[entry.id] = r;
    PIXI.live2d.Live2DModel.from(entry.model, { autoInteract: false }).then(function(model){
      if (live[entry.id] !== r) { model.destroy(); return; }
      r.model = model;
      app.stage.addChild(model);
      apply(live[entry.id].pending || entry, r);
    }).catch(function(e){ post({type:'error', message:'load '+entry.model+': '+e}); });
  });
  for (var id in live) if (!keep[id]) {
    if (live[id].model) { app.stage.removeChild(live[id].model); live[id].model.destroy(); }
    delete live[id];
  }
  chars.forEach(function(entry){ var r = live[entry.id]; if (r && !r.model) r.pending = entry; });
};
window.addEventListener('resize', function(){ for (var id in live) if (live[id].model && live[id].entry) layout(live[id].entry, live[id].model); });
post({type:'ready'});
</script></body></html>`;

function ensureStageFile(): string {
  const f = new File(ROOT, '_stage.html');
  if (!f.exists || f.textSync() !== STAGE_HTML) f.write(STAGE_HTML);
  return f.uri;
}

interface Props {
  chars: Record<string, ShownChar>;
  characters: Record<string, CharacterDef>;
}

export function Live2DLayer({ chars, characters }: Props) {
  const ref = useRef<WebViewHandle>(null);
  const [ready, setReady] = useState(false);
  const uri = useMemo(() => ensureStageFile(), []);

  const scene = useMemo(
    () =>
      Object.entries(chars)
        .filter(([id]) => usesLive2D(characters[id]))
        .map(([id, c]) => {
          const def = characters[id].live2d!;
          const mapped = def.expressions?.[c.expr] ?? {};
          return {
            id,
            model: def.model,
            x: POS_X[c.pos],
            scale: def.scale ?? 1,
            offsetY: def.offsetY ?? 0,
            motion: mapped.motion ?? c.expr,
            expression: mapped.expression,
          };
        }),
    [chars, characters],
  );

  useEffect(() => {
    if (ready) ref.current?.injectJavaScript(`window.setScene(${JSON.stringify(scene)});true;`);
  }, [scene, ready]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <WV
        ref={ref}
        source={{ uri }}
        originWhitelist={['*']}
        allowingReadAccessToURL={ROOT.uri}
        allowFileAccess
        allowFileAccessFromFileURLs
        allowUniversalAccessFromFileURLs
        style={styles.web}
        containerStyle={styles.web}
        scrollEnabled={false}
        onMessage={(e: WebViewMessageEvent) => {
          try {
            const m = JSON.parse(e.nativeEvent.data);
            if (m.type === 'ready') setReady(true);
            else if (__DEV__) console.log('[live2d]', m.type, m.message);
          } catch {
            // ignore
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({ web: { flex: 1, backgroundColor: 'transparent' } });
