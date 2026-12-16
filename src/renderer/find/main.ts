import { mount } from 'svelte'
import '../tokens.css'
import Find from './Find.svelte'

const target = document.getElementById('app')
if (!target) throw new Error('#app is missing from find/index.html')

mount(Find, { target })
