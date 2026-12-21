// Answers for "Ask about MargaNetra" (About page). Written from README.md and the About page; every answer is about
// this app only. src/services/helpSearch.ts picks one by keyword retrieval (BM25), offline. tests/help.test.ts checks
// 20 questions and that questions about other things get no answer.
export interface HelpDoc {
  id: string;
  topic: string;
  keywords: string;
  answer: string;
  link?: [string, string]; // [label, path in the app]
}

export const APP_HELP: HelpDoc[] = [
  { id: 'what', topic: 'What MargaNetra is', keywords: 'what is this app about purpose do',
    answer: 'MargaNetra is a traffic demo that runs in your browser: a street map with traffic alerts, a 3D globe of typical traffic, a graph neural network forecast for Bay Area freeway sensors, and a planning dashboard on a made-up demo city. It is for learning and trying ideas, not for emergencies or directing real traffic.' },
  { id: 'accounts', topic: 'Accounts and sign in', keywords: 'account sign login log register password signup profile user',
    answer: 'There are no accounts and no sign-in. Everything you add stays in this browser.', link: ['Your data', '/your-data'] },
  { id: 'live', topic: 'Is the traffic live', keywords: 'live real time realtime current now actual speeds real',
    answer: 'Only the road speed colours on the Live Radar map are live, and only for New York City (NYC DOT), with the time of the last reading. The city feed can stop; then the map says the reading is old. Speeds in globe place reports are estimates of usual traffic for that hour, not live readings.' },
  { id: 'cities', topic: 'Which cities have live speeds', keywords: 'city cities hyderabad london delhi india my coverage other places outside new york',
    answer: 'Live speeds cover New York City only, because no free, keyless live feed covers other cities. For any other place the globe estimates how busy roads usually are at that local hour, learned from New York roads, so it is a rough guide.' },
  { id: 'gnn', topic: 'Bay Area graph neural network forecast', keywords: 'graph neural network gnn bay area pems sensors 325 freeway forecast trained model',
    answer: 'The Bay Area sensor forecast is a small graph neural network (17,731 weights) trained on PEMS-BAY: 325 freeway sensors, January to June 2017. It runs in your browser and replays a recorded test day (14 June 2017); it is not live.', link: ['Bay Area forecast', '/bay-area-forecast'] },
  { id: 'gnn-accuracy', topic: 'How accurate is the graph network', keywords: 'accurate accuracy error mae good results score performance beat baseline graph help',
    answer: 'On the test part the average error is 1.40 mph at 15 minutes, 1.84 at 30 and 2.36 at 60. That beats "last reading stays" by 12% to 22%, but the same model without the graph is almost as good (1.41, 1.86, 2.38): the graph itself adds little. Published models such as DCRNN do better.', link: ['About', '/about'] },
  { id: 'nyc-forecast', topic: 'New York speed forecast and Traffic Predictor', keywords: 'traffic predictor predict new york forecast 15 60 minutes ahead speed range',
    answer: 'The Traffic Predictor gives speed 15 to 60 minutes ahead with a likely range. It was fitted on 25 New York roads and is only 0.5% to 3% better than assuming the speed stays the same.', link: ['How forecasts work', '/dashboard/how-forecasts-work'] },
  { id: 'alert-model', topic: 'Slowdown alert', keywords: 'slowdown alert jam warning logistic regression half free flow',
    answer: 'The slowdown alert says whether a road will be below half its free-flow speed in 30 minutes. It scores F1 0.759, against 0.758 for "slow now, so slow later". On roads that are still clear it is weak (F1 0.24).' },
  { id: 'crash', topic: 'Crash prediction', keywords: 'crash crashes accident predict collision',
    answer: 'MargaNetra does not predict crashes. A test of predicting crashes from speed did not work (precision 1.1% against 0.7% by chance), so the app does not offer it. You can report an accident yourself on the Live Radar.' },
  { id: 'demo', topic: 'Neura-X demo city', keywords: 'neura-x neurax demo city dashboard made up fake 436 roads savings real',
    answer: 'The Neura-X dashboard runs on a made-up demo city: its 436 roads, junctions, incidents, weekly figures and savings are invented. Deploy, broadcast and green wave buttons are practice runs; nothing is sent anywhere.', link: ['Demo city', '/dashboard'] },
  { id: 'report', topic: 'Report an alert', keywords: 'report add alert incident accident closure hazard pothole mark map submit',
    answer: 'On the Live Radar press Report Alert, or click the map where it happened. Choose accident, closure or hazard, write a short summary and save. The alert is saved in this browser only; nobody else sees it.', link: ['Live Radar', '/radar'] },
  { id: 'confirm', topic: 'Confirm an alert', keywords: 'confirm upvote thumbs agree see this too',
    answer: 'The thumbs-up button on an alert card confirms it. The confirmation is saved in this browser and counted on Your data.' },
  { id: 'data', topic: 'Where my data is kept', keywords: 'data stored saved where privacy upload server cloud kept browser indexeddb',
    answer: 'Your alerts, confirmations, forecast feedback and theme choice stay in this browser (IndexedDB and local storage). Nothing is uploaded to a MargaNetra server; there is none.', link: ['Privacy', '/privacy'] },
  { id: 'delete', topic: 'Download or delete my data', keywords: 'delete remove erase clear download export backup json my data',
    answer: 'Open Your data: it counts what this browser holds, downloads it as a JSON file, and deletes all of it with one button.', link: ['Your data', '/your-data'] },
  { id: 'services', topic: 'Which outside services are used', keywords: 'services third party openstreetmap nominatim overpass open-meteo weather send share tracking',
    answer: 'Maps come from OpenFreeMap and EOX, New York speeds from NYC Open Data, weather from Open-Meteo, place search from Nominatim and nearby roads from Overpass. Each receives only what it needs to answer, such as the map area or your search text. There is no tracking.', link: ['Privacy', '/privacy'] },
  { id: 'offline', topic: 'Does it work offline', keywords: 'offline internet connection without network airplane install',
    answer: 'After the first visit the app opens offline. The Bay Area forecast, the demo city, your alerts, About and Your data work offline. Maps, live New York speeds, weather and place search need the internet.' },
  { id: 'globe', topic: '3D globe and place reports', keywords: '3d globe place report click search city busy typical weather roads',
    answer: 'On the 3D Globe click a city or any point, or search for one, to get typical speed, congestion, delay on a 5 km drive, weather and nearby main roads. Speeds there are estimates for the local hour, not live.', link: ['3D Globe', '/globe'] },
  { id: 'search-fail', topic: 'Place search does not work', keywords: 'search not found failing place search error coordinates',
    answer: 'Place search uses the public Nominatim server, which allows about one request a second and is sometimes busy. Try a city name, or type coordinates such as 17.38, 78.48.' },
  { id: 'voice', topic: 'Spoken briefings and voices', keywords: 'voice speak spoken audio read aloud briefing hindi telugu language sound',
    answer: 'The demo city has spoken briefings in English, Hindi and Telugu, using your browser\'s own voices. If your device has no voice for a language, the app says so.' },
  { id: 'llm', topic: 'Does it use AI chat or a language model', keywords: 'chatgpt gemini llm language model ai chat gpt generative',
    answer: 'No language model or pretrained encoder is used anywhere, and this help box only picks a written answer by matching words. The trained parts are the Bay Area graph network and the New York forecast and alert.' },
  { id: 'sources-label', topic: 'Source labels', keywords: 'source label badge trained fitted rules demo recorded meaning',
    answer: 'Every result carries a "Source:" label: Trained model, Fitted formula, Rules, Demo data (made up), Live data, or Recorded data (not live).' },
  { id: 'theme', topic: 'Dark mode', keywords: 'dark light mode theme colour color night',
    answer: 'Use the Auto, Light and Dark switch in the header. Auto follows your device; a choice you make is kept in this browser.' },
  { id: 'map-blank', topic: 'The map is blank', keywords: 'map blank empty not loading grey tiles satellite blurry',
    answer: 'The map needs the internet; when offline it says so and the alert list still works. The satellite map is a 2016 mosaic at about 10 m per pixel, so it blurs when you zoom in.' },
  { id: 'video', topic: 'Background video', keywords: 'video background highway footage camera cctv own video drop',
    answer: 'The highway video on the home screen is stock footage; no camera footage is analysed anywhere. You can drop a video file of your own on the home screen to play it as the background; it stays on your device.' },
  { id: 'code', topic: 'Source code and licence', keywords: 'source code github open licence license repository cite',
    answer: 'The code is on GitHub at github.com/nikshith-nooka/Marga-Netra-AI under the MIT licence, with a CITATION.cff file for citing it.' },
  { id: 'bug', topic: 'Report a problem', keywords: 'bug problem broken wrong issue feedback contact help error',
    answer: 'Use "Report a problem" below this box: it opens a new issue on the project\'s GitHub page.' },
];

export const REPORT_PROBLEM_URL = 'https://github.com/nikshith-nooka/Marga-Netra-AI/issues/new';
