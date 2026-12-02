"""Write the offline audition page for the exact recorded-phrase manifests."""
from html import escape
import json
import os
from pathlib import Path
import runpy

module = runpy.run_path(str(Path(__file__).with_name("prepare-hybrid.py")))
fingerprint, read, ROOT = (module[name] for name in ("fingerprint", "read", "ROOT"))

base = ROOT / 'artifacts/v04'
manifest = read(base/'samples/manifest.json')
stage = Path(read(base/'hybrid-app.json')['stage'])
exhibits = {exhibit['id']: exhibit for exhibit in read(stage/'data/catalog.generated.json')['exhibits']}
credits = {row['id']: row for row in manifest['recordings']}
out = base/'listening'
out.mkdir(exist_ok=True)


def anchor(label, url):
    return f'<a href="{escape(url, quote=True)}">{escape(label)}</a>'


colors = { 'audition': '待试听', 'personal': '已核入个人馆藏' }
choices = {'unheard': '暂未试听', 'natural': '自然', 'accepted': '可以接受', 'unnatural': '明显不自然'}
sections = []
for row in manifest['species']:
    bird = exhibits[row['id']]
    url = os.path.relpath(stage/'build'/bird['plate']['file'].lstrip('/'), out)
    takes = []
    for index, clip in enumerate(row['clips'], 1):
        kind = '鸣唱' if clip['callType'] == 'song' else '叫声'
        takes.append(f'<label>{kind} {index}<audio data-level="{clip["gain"]}" controls preload="none" src="../samples/{escape(clip["path"], quote=True)}"></audio></label>')
    positive = 'unheard' if row['status'] == 'audition' else read(base/'samples'/row['hearing']['path'])['result']
    options = ''.join(f'<option value="{value}"{" selected" if value == positive else ""}>{label}</option>' for value,label in choices.items())
    credit = credits[row['clips'][0]['recording']]
    sections.append(f'''<article id="{row['id']}"><h2>{escape(row['chinese'])} <small>{escape(row['english'])}</small></h2>
<p><i>{row['scientific']}</i> · {colors[row['status']]}</p>
<img src="{escape(url, quote=True)}" alt="{escape(row['chinese'], quote=True)}科学图谱" loading="lazy">
<p>{anchor(bird['plate']['author'], bird['plate']['source'])} · {anchor(credit['recordist'], credit['source'])} · {anchor('录音许可', credit['license'])}</p>
<div class="takes">{''.join(takes)}</div>
<label>录音鸣句听感 <select aria-label="{escape(row['chinese'], quote=True)}听感" data-species="{row['id']}" data-fingerprint="{fingerprint(row['clips'])}">{options}</select></label></article>''')

html = '''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Birdscape 混合鸟鸣试听</title>
<style>body{margin:0 auto;padding:2rem;max-width:62rem;font:1rem/1.6 system-ui;color:#352a20;background:#f4ebd7}h1,h2{font-family:Georgia,'Songti SC',serif}small{font-size:.72em}article{margin:1.8rem 0;border-top:1px solid #8b766044}img{display:block;max-width:100%;max-height:16rem;mix-blend-mode:multiply}a{color:#2b5539}.takes{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(16rem,100%),1fr));gap:.65rem;margin-bottom:1rem}audio{display:block;width:100%}button,select{font:inherit;padding:.28rem .55rem}</style>
<main><h1>Birdscape 混合鸟鸣试听</h1><p>这页播放本机裁出的真实鸣句。要比较森林的三种来源，在 V0.4 设置的「鸟鸣来源」切换后，选择「V0.3 森林声景」并按「播放鸟鸣」。比较珠颈斑鸠时选择「V0.3 单鸟纯净试听」，保持音量滑杆位置一致。</p>
<p>选出适合长时间作屏保背景的鸣句，再导出评价。森林整体听感可以另外反馈。</p><button id="export">导出听感评价</button>'''
script = '''</main><script>
const fields = [...document.querySelectorAll('select[data-species]')];
const key = 'birdscape-hybrid-hearing-v04';
const collect = () => Object.fromEntries(fields.map(input => [input.dataset.species, {species:input.dataset.species,fingerprint:input.dataset.fingerprint,result:input.value}]));
try { const old = JSON.parse(localStorage.getItem(key)||'{}'); for (const input of fields) { const found=old[input.dataset.species]; if(found?.fingerprint===input.dataset.fingerprint&&[...input.options].some(option=>option.value===found.result)) input.value=found.result; } } catch {}
for(const input of fields) input.addEventListener('change',()=>{try{localStorage.setItem(key,JSON.stringify(collect()));}catch{}});
for(const player of document.querySelectorAll('audio')) {player.volume=Math.min(1,Number(player.dataset.level));player.addEventListener('play',()=>{for(const other of document.querySelectorAll('audio'))if(other!==player)other.pause();});}
document.querySelector('#export').onclick=()=>{const review=collect();const reviewedAt=new Date().toISOString();for(const item of Object.values(review))if(item.result!=='unheard')Object.assign(item,{reviewedBy:'Birdscape local listener',reviewedAt});const url=URL.createObjectURL(new Blob([JSON.stringify(review,null,2)],{type:'application/json'}));Object.assign(document.createElement('a'),{href:url,download:'birdscape-hybrid-hearing.json'}).click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
</script></html>'''
(out/'index.html').write_text(html + '\n'.join(sections) + script, encoding='utf-8')
print(out/'index.html')
