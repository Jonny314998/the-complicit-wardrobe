import {getStandbyMusic} from '/the-complicit-wardrobe/shared/standby-music.mjs';
export function createSound(scene){
 const music=getStandbyMusic(),managed=!!top.ExperienceHost,toggle=document.createElement('button');toggle.type='button';toggle.className='sound-toggle';toggle.innerHTML='<span aria-hidden="true">♪</span><span class="sound-copy">音乐 / MUSIC</span>';scene.append(toggle);
 const off=music.subscribe(state=>{scene.dataset.music=state.playing?'playing':'waiting';toggle.classList.toggle('ready',state.playing);toggle.classList.toggle('muted',state.muted);toggle.setAttribute('aria-label',state.muted?'音乐已静音 / Music muted':state.playing?'音乐正在播放 / Music playing':'点击播放音乐 / Play music');toggle.querySelector('.sound-copy').textContent=state.muted?'静音 / MUTED':'音乐 / MUSIC'});
 toggle.addEventListener('click',event=>{event.stopPropagation();if(!music.state.playing)music.prime();else music.toggle()});
 return{start(){if(Experience.active){if(managed)music.prime();else music.setActive(true,{fadeSeconds:0})}},unlock:()=>music.prime(),fadeIn(seconds=2){return managed?music.prime():music.setActive(true,{fadeSeconds:seconds})},pause(){if(!managed)music.setActive(false)},glassTap(){},crossing(){},dispose(){off();toggle.remove();if(!managed)music.setActive(false)}};
}
