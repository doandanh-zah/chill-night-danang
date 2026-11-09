import * as THREE from 'three';
import {World,loadTextures} from '../../world.js';
import {generateMiquangLevel} from '../../level.js';
import {loadBridgeModel} from '../../dragon.js';
const base=document.createElement('base');base.href='/';document.head.prepend(base);
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(1);renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;document.body.append(renderer.domElement);
const scene=new THREE.Scene();scene.fog=new THREE.FogExp2(0x101624,.00054);
const camera=new THREE.PerspectiveCamera(68,innerWidth/innerHeight,.1,20000);
const[tex,model]=await Promise.all([loadTextures(renderer),loadBridgeModel()]);tex.bridgeModel=model;
const level=generateMiquangLevel(48271),world=new World(scene,level,tex,'high');
world.sky.userData.setNightLook(false,.85);world.waterU.uDawn.value=.85;
function draw(from,to){camera.position.fromArray(from);camera.lookAt(...to);camera.updateMatrixWorld();world.update(12,camera.position);renderer.render(scene,camera);}
window.cityQA={THREE,world,level,renderer,scene,camera,draw};draw([425,8,448],[410,7,440]);window.cityReady=true;
