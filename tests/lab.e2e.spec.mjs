import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
function eurostatFixture(url){
 const p=new URL(url).searchParams,geo=p.get('geo');
 const times=p.get('time')?[p.get('time')]:['2001','2009','2025'];
 const ages=['TOTAL',...Array.from({length:18},(_,i)=>i===0?'Y_LT5':i===17?'Y_GE85':'Y'+(i*5)+'-'+(i*5+4)),'UNK'];
 const idx=a=>Object.fromEntries(a.map((v,i)=>[v,i]));
 const value={};let totalM=0,totalF=0;
 for(let time=0;time<times.length;time++){
  totalM=0;totalF=0;
  for(let i=1;i<=18;i++){
   const m=1000+i*2+time,f=1100+i*2+time;
   value[(ages.length+i)*times.length+time]=m;
   value[(2*ages.length+i)*times.length+time]=f;
   totalM+=m;totalF+=f;
  }
  value[ages.length*times.length+time]=totalM;
  value[2*ages.length*times.length+time]=totalF;
  value[(2*ages.length-1)*times.length+time]=0;
  value[(3*ages.length-1)*times.length+time]=0;
 }
 return {id:['freq','unit','sex','age','geo','time'],size:[1,1,3,ages.length,1,times.length],dimension:{freq:{category:{index:{A:0}}},unit:{category:{index:{NR:0}}},
  sex:{category:{index:{T:0,M:1,F:2}}},age:{category:{index:idx(ages)}},geo:{category:{index:{[geo]:0}}},time:{category:{index:idx(times)}}},
 value,updated:'2026-09-25'};
}
function ineFixture(url){
 const match=url.match(/date=(\d{4})0101/),year=Number(match?.[1]||2025),arr=[];
 const openAge=year<1981?85:100;
 let total=0;
 for(let a=0;a<openAge;a++){for(const [sex,value] of [['Hombres',1000+a],['Mujeres',1200+a]]){arr.push({Nombre:'Total Nacional. '+a+' años. '+sex+'. Población. Número. ',Data:[{Anyo:year,Valor:value}]});total+=value;}}
 for(const [sex,value] of [['Hombres',10000+year],['Mujeres',12000+year]]){arr.push({Nombre:sex+'. '+openAge+' y más años. Total Nacional. Población. Número. ',Data:[{Anyo:year,Valor:value}]});total+=value;}
 arr.push({Nombre:'Total Nacional. Todas las edades. Total. Población. Número. ',Data:[{Anyo:year,Valor:total}]});
 return arr;
}

test('tipologías docentes, dos pirámides reales y comparación',async({page})=>{
 await page.route('**/servicios.ine.es/wstempus/js/es/DATOS_TABLA/**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(ineFixture(route.request().url()))}));
 await page.route('**/ec.europa.eu/eurostat/api/**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(eurostatFixture(route.request().url()))}));
 await page.goto('/');
 await expect(page.getByRole('heading',{name:'Tipos de pirámides poblacionales'})).toBeVisible();
 await expect(page.locator('.type-card')).toHaveCount(12);
 await page.locator('#formA button').click();await page.locator('#formB button').click();
 await expect(page.locator('#chartA svg')).toBeVisible();
 await expect(page.locator('#chartB svg')).toBeVisible();
 await expect(page.locator('#tableA tbody tr')).toHaveCount(18);
 await expect(page.locator('#analyze')).toBeEnabled();
 await page.locator('#analyze').click();await expect(page.locator('#results')).toContainText('Comparación de estructuras poblacionales');
 await page.locator('#view').selectOption('absolute');
 await expect(page.locator('#chartA')).toContainText('Efectivos');
 await page.locator('#swap').click();await expect(page.locator('#analyze')).toBeEnabled();
});
test('el bloqueo de la API del INE conserva la comparación inicial y la selección territorial',async({page})=>{
 await page.route('**/servicios.ine.es/**',route=>route.abort('failed'));
 await page.route('**/ec.europa.eu/eurostat/api/**',route=>route.fulfill({json:eurostatFixture(route.request().url())}));
 await page.goto('/');
 await expect(page.locator('#metaA')).toContainText('Copia del INE descargada');
 await expect(page.locator('#tableA tbody tr')).toHaveCount(18);
 await expect(page.locator('#analyze')).toBeEnabled();
 await page.locator('#formA [name=place]').selectOption('AN');
 await page.locator('#formA button').click();
 await expect(page.locator('#metaA')).toContainText('Andalucía');
 await expect(page.locator('#metaA')).toContainText('2026');
 await expect(page.locator('#tableA tbody tr')).toHaveCount(18);
});
test('una fuente inaccesible produce un error y no inventa datos',async({page})=>{
 await page.route('**/ec.europa.eu/eurostat/api/**',route=>route.fulfill({status:503,body:'Unavailable'}));
 await page.goto('/');await page.locator('#formB button').click();
 await expect(page.locator('#statusB')).toContainText('No se han podido obtener datos válidos');
 await expect(page.locator('#chartB svg')).toHaveCount(0);await expect(page.locator('#analyze')).toBeDisabled();
});
test('accesibilidad automática de la página y estados',async({page})=>{
 await page.goto('/');
 const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
 expect(result.violations).toEqual([]);
});

test('ajustes de lectura con teclado, reflujo, persistencia y restablecimiento',async({page})=>{
 await page.route('**/servicios.ine.es/wstempus/js/es/DATOS_TABLA/**',route=>route.fulfill({json:ineFixture(route.request().url())}));
 await page.route('**/ec.europa.eu/eurostat/api/**',route=>route.fulfill({json:eurostatFixture(route.request().url())}));
 await page.setViewportSize({width:320,height:800});
 await page.goto('/');
 await page.keyboard.press('Tab');
 await expect(page.getByRole('link',{name:'Saltar al contenido'})).toBeFocused();
 await page.keyboard.press('Tab');
 await expect(page.getByRole('link',{name:'Saltar al comparador'})).toBeFocused();
 await page.keyboard.press('Enter');
 await expect(page.locator('#comparador')).toBeFocused();
 await page.getByRole('link',{name:'Ajustes de accesibilidad'}).click();
 await expect(page.locator('#accessibility summary')).toBeFocused();
 await page.getByLabel('Tamaño del texto').selectOption('200');
 await page.getByLabel('Alto contraste').check();
 await page.getByLabel('Mayor espaciado de lectura').check();
 await expect(page.locator('body')).toHaveCSS('font-size','32px');
 await expect(page.locator('body')).toHaveCSS('background-color','rgb(0, 0, 0)');
 await expect(page.locator('#analyze')).toBeEnabled();
 await page.locator('#analyze').click();
 const layoutWidth=()=>page.evaluate(()=>document.documentElement.scrollWidth);
 expect(await layoutWidth()).toBe(320);
 await page.getByLabel('Mostrar tablas en lugar de gráficos').check();
 await expect(page.locator('#chartA')).toBeHidden();
 await expect(page.locator('#tableA table')).toBeVisible();
 await expect(page.locator('#tableB table')).toBeVisible();
 await expect(page.locator('.cohorts-detail table')).toBeVisible();
 expect(await layoutWidth()).toBe(320);
 await page.reload();
 await expect(page.locator('body')).toHaveCSS('font-size','32px');
 await expect(page.locator('html')).toHaveAttribute('data-tables','');
 await page.locator('#accessibility summary').click();
 await page.getByRole('button',{name:'Restablecer ajustes'}).click();
 await expect(page.locator('body')).toHaveCSS('font-size','16px');
 await expect(page.getByLabel('Alto contraste')).not.toBeChecked();
 await expect(page.getByLabel('Mostrar tablas en lugar de gráficos')).not.toBeChecked();
 expect(await layoutWidth()).toBe(320);
});

test('tablas y avisos son accesibles con contraste alto y colores del sistema',async({page})=>{
 await page.route('**/servicios.ine.es/wstempus/js/es/DATOS_TABLA/**',route=>route.fulfill({json:ineFixture(route.request().url())}));
 await page.route('**/ec.europa.eu/eurostat/api/**',route=>route.fulfill({json:eurostatFixture(route.request().url())}));
 await page.goto('/');
 await page.locator('#accessibility summary').click();
 await page.getByLabel('Alto contraste').check();
 await page.getByLabel('Mostrar tablas en lugar de gráficos').check();
 await page.locator('#analyze').click();
 await expect(page.locator('#results').getByRole('heading',{level:3})).toBeFocused();
 await expect(page.locator('.cohorts-detail').getByRole('table')).toBeVisible();
 const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
 expect(result.violations).toEqual([]);
 await page.getByLabel('Mostrar tablas en lugar de gráficos').uncheck();
 await page.emulateMedia({forcedColors:'active',reducedMotion:'reduce'});
 await expect(page.locator('#chartA svg')).toBeVisible();
 expect(await page.locator('#chartA .bar-m').first().evaluate(element=>getComputedStyle(element).fill)).not.toBe('none');
});

test('Alemania 2009: carga directa Eurostat con grupos quinquenales oficiales',async({page})=>{
 await page.route('**/servicios.ine.es/wstempus/js/es/DATOS_TABLA/**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(ineFixture(route.request().url()))}));
 await page.route('**/ec.europa.eu/eurostat/api/**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(eurostatFixture(route.request().url()))}));
 await page.goto('/');
 await page.locator('#formA [name=provider]').selectOption('eurostat');
 await page.locator('#formA [name=place]').selectOption('DE');
 await page.locator('#formA [name=year]').selectOption('2009');
 await page.locator('#formA button').click();
 await expect(page.locator('#statusA')).toContainText('Datos oficiales cargados');
 await expect(page.locator('#tableA tbody tr')).toHaveCount(18);
 await expect(page.locator('#metaA')).toContainText('Alemania');
 await expect(page.locator('#metaA')).toContainText('2009');
});
test('cambiar de Eurostat a Idescat durante el catálogo mantiene territorio, año y fuente sincronizados',async({page})=>{
 await page.route('**/servicios.ine.es/wstempus/js/es/DATOS_TABLA/**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(ineFixture(route.request().url()))}));
 let release;
 const pending=new Promise(resolve=>{release=resolve;});
 await page.route('**/ec.europa.eu/eurostat/api/**',async route=>{
  await pending;
  await route.fulfill({json:eurostatFixture(route.request().url())});
 });
 try{
  await page.goto('/');
  await expect(page.locator('#formB [name=year]')).toBeDisabled();
  await page.locator('#formB [name=provider]').selectOption('idescat');
  await expect(page.locator('#formB [name=place]')).toHaveValue('BCN_M');
  await expect(page.locator('#formB [name=year]')).toHaveValue('2025');
  await expect(page.locator('#formB [name=year]')).toBeEnabled();
  await page.locator('#formB button').click();
  const response=page.waitForResponse('**/ec.europa.eu/eurostat/api/**');
  release();
  await response;
  await expect(page.locator('#metaB')).toContainText('Idescat');
  await expect(page.locator('#formB [name=year] option')).toHaveCount(1);
 }finally{release();}
});

test('INE 1974 y 1975 conserva el grupo 85+ al comparar e intercambiar A y B',async({page})=>{
 await page.route('**/servicios.ine.es/wstempus/js/es/DATOS_TABLA/**',route=>route.fulfill({json:ineFixture(route.request().url())}));
 await page.route('**/ec.europa.eu/eurostat/api/**',route=>route.fulfill({json:eurostatFixture(route.request().url())}));
 await page.goto('/#comparador');
 await page.locator('#formB [name=provider]').selectOption('ine');
 await page.locator('#formA [name=year]').selectOption('1974');
 await page.locator('#formB [name=year]').selectOption('1975');
 await page.locator('#formA button').click();
 await page.locator('#formB button').click();
 await expect(page.locator('#tableA tbody tr').last()).toContainText('85+');
 await expect(page.locator('#tableA tbody tr').last()).toContainText('11.974');
 await expect(page.locator('#tableB tbody tr').last()).toContainText('11.975');
 await page.locator('#analyze').click();
 await expect(page.locator('#results')).toContainText('evolución entre 1974 y 1975');
 await page.locator('#swap').click();
 await expect(page.locator('#formA [name=year]')).toHaveValue('1975');
 await expect(page.locator('#tableA tbody tr').last()).toContainText('11.975');
 await expect(page.locator('#formB [name=year]')).toHaveValue('1974');
 await expect(page.locator('#analyze')).toBeEnabled();
});

test('exportaciones de la comparación real incluyen procedencia y series completas',async({page})=>{
 await page.route('**/servicios.ine.es/wstempus/js/es/DATOS_TABLA/**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(ineFixture(route.request().url()))}));
 await page.route('**/ec.europa.eu/eurostat/api/**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(eurostatFixture(route.request().url()))}));
 await page.goto('/');
 await expect(page.locator('#statusA')).toContainText('Datos oficiales cargados');
 await expect(page.locator('#statusB')).toContainText('Datos oficiales cargados');
 await page.locator('#analyze').click();
 const first=page.waitForEvent('download');await page.locator('#export').click();const download=await first;
 expect(download.suggestedFilename()).toContain('comparacion-estructura-social.txt');
 const text=(await import('node:fs/promises')).readFile(await download.path(),'utf8'); 
 expect(await text).toContain('INE');expect(await text).toContain('Eurostat');
 const second=page.waitForEvent('download');await page.locator('#exportCSV').click();const csv=await second;
 const body=await (await import('node:fs/promises')).readFile(await csv.path(),'utf8');
 expect(body).toContain('Piramide;Fuente;Territorio;Año;Edad;Hombres;Mujeres');
 expect(body.split('\n').filter(row=>row.startsWith('A;')).length).toBe(18);
 expect(body.split('\n').filter(row=>row.startsWith('B;')).length).toBe(18);
 await page.locator('#tableA').locator('..').locator('summary').click();
 await page.keyboard.press('Tab');
 await expect(page.locator('#tableA')).toBeFocused();
 const print=await page.evaluate(()=>{
  let visibleRows;
  window.print=()=>{
   window.dispatchEvent(new Event('beforeprint'));
   visibleRows=document.querySelectorAll('#comparador details[open] tbody tr').length;
   window.dispatchEvent(new Event('afterprint'));
  };
  document.querySelector('#print').click();
  return {visibleRows,openDetails:document.querySelectorAll('#comparador details[open]').length};
 });
 expect(print).toEqual({visibleRows:54,openDetails:1});
 const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
 expect(axe.violations).toEqual([]);
});
test('el catálogo no ofrece años con cohortes oficialmente incompletas',async({page})=>{
 await page.route('**/servicios.ine.es/wstempus/js/es/DATOS_TABLA/**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(ineFixture(route.request().url()))}));
 await page.route('**/ec.europa.eu/eurostat/api/**',route=>{
  const json=eurostatFixture(route.request().url());
  if(!new URL(route.request().url()).searchParams.get('time')){
   const ages=20,n=3,yearIndex=json.dimension.time.category.index['2009'];
   delete json.value[(ages+17)*n+yearIndex]; // 80-84 años, hombres, 2009
  }
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(json)});
 });
 await page.goto('/');
 await expect(page.locator('#statusB')).toContainText('Datos oficiales cargados');
 await expect(page.locator('#formB [name=year] option[value="2009"]')).toHaveCount(0);
 await expect(page.locator('#formB [name=year] option[value="2025"]')).toHaveCount(1);
});

test('lectura comparada académica: nueve apartados, cohortes y síntesis',async({page})=>{
 await page.route('**/servicios.ine.es/wstempus/js/es/DATOS_TABLA/**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(ineFixture(route.request().url()))}));
 await page.route('**/ec.europa.eu/eurostat/api/**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(eurostatFixture(route.request().url()))}));
 await page.goto('/');
 await expect(page.locator('#statusA')).toContainText('Datos oficiales cargados');
 await expect(page.locator('#statusB')).toContainText('Datos oficiales cargados');
 await page.locator('#analyze').click();
 await expect(page.locator('#results .academic-section')).toHaveCount(9);
 await expect(page.locator('#results')).toContainText('Morfología: base, tronco y cúspide');
 await expect(page.locator('#results')).toContainText('Estructura por sexo y edad');
 await expect(page.locator('#results')).toContainText('puntos porcentuales');
 await page.locator('#results .cohorts-detail summary').click();
 await expect(page.locator('#results .cohorts-detail tbody tr')).toHaveCount(18);
 await page.locator('#readingMode').selectOption('summary');
 await expect(page.locator('#results .academic-section')).toHaveCount(5);
 const pending=page.waitForEvent('download');await page.locator('#export').click();const file=await pending;
 const txt=await (await import('node:fs/promises')).readFile(await file.path(),'utf8');
 expect(txt).toContain('LECTURA COMPARADA');
 expect(txt).toContain('Morfología: base, tronco y cúspide');
 expect(txt).toContain('GRUPOS DE EDAD (17 QUINQUENALES Y 85+ ABIERTO)');
});

function territoryFixture(territory,year,grouped=false){
 const rows=[],ages=grouped?[...Array.from({length:20},(_,i)=>'De '+i*5+' a '+(i*5+4)+' años'),'De 100 y más años']:
  [...Array.from({length:100},(_,i)=>i+' años'),'100 y más años'];
 for(const [sex,extra] of [['Hombres',0],['Mujeres',30]]){
  let sum=0;
  for(let i=0;i<ages.length;i++){
   const v=100+i+extra;sum+=v;
   rows.push({Nombre:territory+'. '+ages[i]+'. '+sex+'. Población. Número.',Data:[{Anyo:year,Valor:v}]});
  }
  rows.push({Nombre:territory+'. Todas las edades. '+sex+'. Población. Número.',Data:[{Anyo:year,Valor:sum}]});
 }
 return rows;
}
test('12 modelos, INE Cataluña y municipios y destaque conjunto de cohortes',async({page})=>{
 await page.route('**/servicios.ine.es/wstempus/js/es/DATOS_TABLA/**',route=>{
  const url=route.request().url(),year=Number(url.match(/date=(\d{4})0101/)?.[1]||2025);
  let payload;
  if(url.includes('/59238?'))payload=territoryFixture('Cataluña',year);
  else if(url.includes('/59589?'))payload=territoryFixture('Barcelona',year);
  else if(url.includes('/69129?'))payload=territoryFixture('08019 Barcelona',year,true);
  else payload=ineFixture(url);
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(payload)});
 });
 await page.route('**/ec.europa.eu/eurostat/api/**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(eurostatFixture(route.request().url()))}));
 await page.goto('/');
 await expect(page.locator('.type-card')).toHaveCount(12);
 await page.locator('#formA [name=place]').selectOption('CT');
 await page.locator('#formA [name=year]').selectOption('2026');
 await page.locator('#formA button').click();
 await expect(page.locator('#metaA')).toContainText('59238');
 await expect(page.locator('#metaA')).toContainText('Cataluña');
 await page.locator('#formA [name=provider]').selectOption('idescat');
 await page.locator('#formA [name=place]').selectOption('BCN_M');
 await page.locator('#formA [name=year]').selectOption('2025');
 await page.locator('#formA button').click();
 await expect(page.locator('#metaA')).toContainText('Idescat');
 await expect(page.locator('#statsA')).toContainText('1.713.247');
 await expect(page.locator('#tableA tbody tr')).toHaveCount(18);
 await page.locator('#focus').selectOption('diff');
 await expect(page.locator('#analyze')).toBeEnabled();
 await page.locator('#analyze').click();
 await expect(page.locator('#results')).toContainText('Cohortes con mayor diferencia');
 await expect(page.locator('#chartA .bar-m:not(.dim)')).toHaveCount(3);
 await expect(page.locator('#chartB .bar-m:not(.dim)')).toHaveCount(3);
 const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
 expect(result.violations).toEqual([]);
});
