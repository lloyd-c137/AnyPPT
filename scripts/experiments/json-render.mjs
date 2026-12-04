import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { defineCatalog } from '@json-render/core';
import { schema } from '@json-render/react/schema';
import { Renderer, JSONUIProvider, defineRegistry } from '@json-render/react';
import { z } from 'zod';
const names=['Slide','Headline','Chart','Diagram','Explanation','Comparison','Evidence'];
const catalog=defineCatalog(schema,{ components:Object.fromEntries(names.map(name=>[name,{props:z.object({text:z.string().optional()}),slots:['default'],description:name}])),actions:{} });
const {registry}=defineRegistry(catalog,{ components:Object.fromEntries(names.map(name=>[name,({props,children})=>React.createElement(name==='Slide'?'article':'section',{'data-component':name},props.text,children)])) });
for(const pair of [['Headline','Chart'],['Diagram','Explanation'],['Comparison','Evidence']]){
 const spec={root:'slide',elements:{slide:{type:'Slide',props:{},children:['a','b']},a:{type:pair[0],props:{text:'First component'},children:[]},b:{type:pair[1],props:{text:'Second component'},children:[]}}};
 const html=renderToStaticMarkup(React.createElement(JSONUIProvider,{registry},React.createElement(Renderer,{spec,registry})));
 console.log(JSON.stringify({composition:pair.join('+'),rendered:html.includes('First component')&&html.includes('Second component'),bytes:html.length}));
}
