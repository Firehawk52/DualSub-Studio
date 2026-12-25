import React,{useLayoutEffect,useRef,useSyncExternalStore} from 'react'

const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const subscribe=fn=>{
 reduced.addEventListener('change',fn)
 return ()=>reduced.removeEventListener('change',fn)
}
export function useReducedMotion(){
 return useSyncExternalStore(subscribe,()=>reduced.matches)
}

export function WaveLayer({motion}){
 const ref=useRef()
 const reduce=useReducedMotion()
 useLayoutEffect(()=>{
   // Change the rate on the existing animations to keep their current phase.
   if(!reduce)for(const animation of ref.current.getAnimations({subtree:true})){
     animation.updatePlaybackRate(motion.speed)
   }
 },[motion.speed,reduce])
 return <div aria-hidden="true" ref={ref} className={motion.enabled?'waves':'waves paused'}/>
}
