document.getElementById('skeleton-overlay').style.display = 'flex';
(function() {
  const logoImg = document.getElementById('logo-img');
  const possible = ['logo.png', 'logo.jpg', 'logo.jpeg'];
  function tryNext(index) {
    if (index >= possible.length) return;
    const url = possible[index];
    const img = new Image();
    img.onload = () => {
      logoImg.src = url;
      logoImg.style.display = 'inline-block';
    };
    img.onerror = () => tryNext(index + 1);
    img.src = url;
  }
  tryNext(0);
})();
(function() {
  function setFavicon(url) {
    let link = document.querySelector("link[rel='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = url;
  }

  // Try logo.html first (draw it to canvas)
  fetch('logo.html')
    .then(r => r.text())
    .then(html => {
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');
      const svg = doc.querySelector('svg');
      if (svg) {
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 64;
        const ctx = canvas.getContext('2d');
        const img = new Image();
        const svgData = new XMLSerializer().serializeToString(svg);
        const blob = new Blob([svgData], {type: 'image/svg+xml'});
        const url = URL.createObjectURL(blob);
        img.onload = () => {
          ctx.drawImage(img, 0, 0, 64, 64);
          setFavicon(canvas.toDataURL('image/png'));
          URL.revokeObjectURL(url);
        };
        img.src = url;
      }
    })
    .catch(() => {
      fetch('logo.jpg', {method: 'HEAD'})
        .then(r => { if (r.ok) setFavicon('logo.jpg'); })
        .catch(() => {});
    });
})();
</script>

<script src="addon/lint/lint.js"></script>
<link rel="stylesheet" href="addon/lint/lint.css">
<script src="addon/lint/javascript-lint.js"></script>
<script src="https://unpkg.com/jshint/dist/jshint.js"></script><script src="addon/search/searchcursor.js"></script>
<script src="addon/search/match-highlighter.js"></script>
<script src="addon/dialog/dialog.js"></script>
<link rel="stylesheet" href="addon/dialog/dialog.css"><script src="addon/hint/show-hint.js"></script>
<link rel="stylesheet" href="addon/hint/show-hint.css">
  <script type="module">
    import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
    import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
    import { 
  getFirestore, collection, doc, getDoc, getDocs, setDoc, deleteDoc, query, where,
  updateDoc, arrayUnion, arrayRemove, increment, orderBy, limit, startAfter, addDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

    const firebaseConfig = {
      apiKey: "AIzaSyCvF2BV5MBU6AMQOByD9Q5g4wZXF0a9W1g",
      authDomain: "movement-player.firebaseapp.com",
      projectId: "movement-player",
      storageBucket: "movement-player.firebasestorage.app",
      messagingSenderId: "55543297155",
      appId: "1:55543297155:web:b8ef612f7041bcab7617b6"
    }; //yo why are you here? here for steal my server info? get out 🤬

    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);
    const db = getFirestore(app);

    let currentUser = null;
    let currentProject = null;
    let openTabs = [];
    let activeTab = null;
    let editorInstances = {};
    let projectFiles = [];
    let modalCallback = null;
    let editorMode = 'code';
    let editorTheme = 'dark';

    const params = new URLSearchParams(window.location.search);
    const siteParam = params.get('site');

  // NEW: exploration & post‑login helpers
let explorationMode = false;
let postLoginAction = null;


// ========== PROFILE SYSTEM ==========

async function loadProfile(uid) {
  const docSnap = await getDoc(doc(db, 'users', uid));
  return docSnap.exists() ? docSnap.data() : null;
}

async function saveProfileToDB(uid, data) {
  await setDoc(doc(db, 'users', uid), data, { merge: true });
}

window.openProfile = async function() {
  if (!currentUser) return;
  const profile = await loadProfile(currentUser.uid) || {
    uid: currentUser.uid,
    name: '',
    username: '',
    profilePic: ''
  };
  document.getElementById('profile-name-input').value = profile.name || '';
  document.getElementById('profile-username-input').value = profile.username || '';
  const picPreview = document.getElementById('profile-pic-preview');
  picPreview.src = profile.profilePic || '';
  document.getElementById('profile-modal').style.display = 'flex';
};

window.closeProfile = function() {
  document.getElementById('profile-modal').style.display = 'none';
};

window.saveProfile = async function() {
  const name = document.getElementById('profile-name-input').value.trim();
  const username = document.getElementById('profile-username-input').value.trim();
  const profilePic = document.getElementById('profile-pic-preview').src;
  const data = { name, username, profilePic };
  if (!username) { showToast('Username required'); 
  return; 
    
  }
  
  await saveProfileToDB(currentUser.uid, data);
  showToast('Profile saved');
  closeProfile();
};

// Handle profile pic upload (Base64)
document.getElementById('profile-pic-input').addEventListener('change', function(e) {
  const file = e.target.files[0];
  if (!file) return;
  // Compress / resize if needed – for now just base64
  const reader = new FileReader();
  reader.onload = () => {
    document.getElementById('profile-pic-preview').src = reader.result;
  };
  reader.readAsDataURL(file);
});


function showNotFoundPage() {
  document.getElementById('landing-page').style.display = 'none';
  document.getElementById('dashboard-view').style.display = 'none';
  document.getElementById('editor-view').style.display = 'none';
  document.getElementById('fullscreen-view').style.display = 'none';
  document.getElementById('not-found-view').style.display = 'flex';
  document.getElementById('nav').style.display = 'none';
}

function hideNotFoundPage() {
  document.getElementById('not-found-view').style.display = 'none';
}

function showExplorationBanner(projectName) {
  let banner = document.getElementById('exploration-banner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'exploration-banner';
    banner.style.background = '#f9e2af';
    banner.style.color = '#1e1e2e';
    banner.style.padding = '6px 1rem';
    banner.style.textAlign = 'center';
    banner.style.fontWeight = '700';
    banner.style.fontSize = '0.9rem';
    banner.style.display = 'flex';
    banner.style.justifyContent = 'space-between';
    banner.style.alignItems = 'center';
    const topbar = document.querySelector('.editor-topbar');
    topbar.parentNode.insertBefore(banner, topbar.nextSibling);
  }
  banner.innerHTML = `You are viewing <strong>${projectName}</strong>. Changes won't be saved. <span><a href="#" style="color:#4c2e9e; font-weight:bold;" onclick="showToast('Sign in to fork and save.')">Fork</a></span>`;
}

function removeExplorationElements() {
  const banner = document.getElementById('exploration-banner');
  if (banner) banner.remove();
  const forkBtn = document.getElementById('fork-btn');
  if (forkBtn) forkBtn.remove();
  const saveBtn = document.getElementById('save-btn');
  saveBtn.innerHTML = '<i class="fa fa-save"></i> Save';
  saveBtn.disabled = false;
  saveBtn.style.opacity = '1';
}

async function loadProjectForExploration(projectId, projectData) {
  explorationMode = true;
  currentProject = { id: projectId, name: projectData.name, status: projectData.status };
  projectFiles = projectData.files || [{ filename: 'index.html', content: '<h1>Empty</h1>' }];
  openTabs = projectFiles.length > 0 ? [projectFiles[0].filename] : [];
  activeTab = openTabs[0] || null;
  editorInstances = {};
  editorMode = 'code';

  document.getElementById('editor-project-name').textContent = projectData.name;
  document.getElementById('mode-code').classList.add('active');
  document.getElementById('mode-split').classList.remove('active');
  document.getElementById('mode-preview').classList.remove('active');

  document.getElementById('landing-page').style.display = 'none';
  document.getElementById('dashboard-view').style.display = 'none';
  document.getElementById('editor-view').style.display = 'flex';

  const selectEl = document.getElementById('global-status-select');
  if (selectEl) selectEl.remove();

  showExplorationBanner(projectData.name);
  const saveBtn = document.getElementById('save-btn');
  saveBtn.innerHTML = '<i class="fa fa-lock"></i> Locked';
  saveBtn.disabled = true;
  saveBtn.style.opacity = '0.5';

  addForkButton(projectData.name);
  renderFileTree();
  renderTabs();
  renderEditorContent();
}

function addForkButton(projectName) {
  if (document.getElementById('fork-btn')) return;
  const saveBtn = document.getElementById('save-btn');
  const forkBtn = document.createElement('button');
  forkBtn.id = 'fork-btn';
  forkBtn.className = 'etb-btn';
  forkBtn.innerHTML = '<i class="fa fa-code-fork"></i> Fork';
  forkBtn.style.background = '#fab387';
  forkBtn.style.color = '#1e1e2e';
  forkBtn.onclick = () => {
    if (!currentUser) {
      postLoginAction = { type: 'fork', projectName: currentProject.name };
      openthe('log');
    } else {
      openModal(`Fork "${currentProject.name}"`, 'my-fork', 'Fork', async (newName) => {
        await forkProjectFromView(currentProject.id, newName);
      });
    }
  };
  saveBtn.parentNode.insertBefore(forkBtn, saveBtn.nextSibling);
}

async function forkProjectFromView(sourceProjectId, newName) {
  const cleanName = newName.toLowerCase().replace(/[^a-z0-9-_]/g, '-');
  const existing = await getDocs(query(collection(db, 'projects'), where('name', '==', cleanName), where('uid', '==', currentUser.uid)));
  if (!existing.empty) {
    showToast('You already have a project with that name');
    return;
  }
  const sourceSnap = await getDoc(doc(db, 'projects', sourceProjectId));
  const sourceData = sourceSnap.data();
  const newId = cleanName + '-' + Date.now();
  await setDoc(doc(db, 'projects', newId), {
    name: cleanName,
    uid: currentUser.uid,
    status: 'private',
    files: sourceData.files || [],
    likes: 0,
    dislikes: 0,
    likesBy: [],
    dislikesBy: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    forkedFrom: sourceProjectId
  });
  closeModal();
  showToast('Project forked!');
  window.openEditor(newId);
}

// view param handler
async function handleViewParam(projectName) {
  const snap = await getDocs(query(collection(db, 'projects'), where('name', '==', projectName), where('status', '==', 'public')));
  if (snap.empty) {
    showNotFoundPage();
    showToast('Project not found or not public');
    document.getElementById('landing-page').style.display = 'block';
    return;
  }
  const docSnap = snap.docs[0];
  const data = docSnap.data();
  await loadProjectForExploration(docSnap.id, data);
}

// fork param handler (auto‑fork)
async function autoForkAndOpen(projectName) {
  const snap = await getDocs(query(collection(db, 'projects'), where('name', '==', projectName), where('status', '==', 'public')));
  if (snap.empty) {
    showToast('Project not found or not public');
    return;
  }
  const sourceDoc = snap.docs[0];
  const sourceData = sourceDoc.data();
  const sourceName = sourceData.name;
  openModal(`Fork "${sourceName}"`, 'my-fork', 'Fork', async (newName) => {
    const cleanName = newName.toLowerCase().replace(/[^a-z0-9-_]/g, '-');
    const existing = await getDocs(query(collection(db, 'projects'), where('name', '==', cleanName), where('uid', '==', currentUser.uid)));
    if (!existing.empty) {
      showToast('You already have a project with that name');
      return;
    }
    const newId = cleanName + '-' + Date.now();
    await setDoc(doc(db, 'projects', newId), {
      name: cleanName,
      uid: currentUser.uid,
      status: 'private',
      files: sourceData.files || [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      forkedFrom: sourceDoc.id
    });
    closeModal();
    showToast('Project forked!');
    window.openEditor(newId);
  });
}

async function handleForkParam(projectName, user) {
  const snap = await getDocs(query(collection(db, 'projects'), where('name', '==', projectName), where('status', '==', 'public')));
  if (snap.empty) {
    showNotFoundPage();
    showToast('Project not found or not public');
    window.location.href = '/';
    return;
  }
  if (user) {
    await autoForkAndOpen(projectName);
  } else {
    postLoginAction = { type: 'fork', projectName };
    openthe('log');
  }
}

// search param handler
function handleSearchParam(term) {
  searchMode = true;
  document.getElementById('landing-page').style.display = 'none';
  document.getElementById('editor-view').style.display = 'none';
  document.getElementById('fullscreen-view').style.display = 'none';
  const dash = document.getElementById('dashboard-view');
  dash.style.display = 'block';
  document.querySelector('.dash-header h2').textContent = 'Search Results';
  document.querySelector('.twobtn').style.display = 'none';
  document.getElementById('albumSearch').style.display = 'none';
  const globalSearch = document.getElementById('globalSearch');
  globalSearch.style.display = 'block';
  globalSearch.value = term;
  searchGlobalProjects().then(() => attachSearchResultHandlers());
}

function attachSearchResultHandlers() {
  const grid = document.getElementById('album-grid');
  grid.querySelectorAll('.project-card button').forEach(btn => btn.removeAttribute('onclick'));
  grid.onclick = (e) => {
    const button = e.target.closest('button');
    const card = e.target.closest('.project-card');
    if (!button || !card) return;
    const projectId = card.dataset.projectId;
    if (!projectId) return;
    if (button.classList.contains('card-btn-view')) {
      e.preventDefault();
      loadExplorationById(projectId);
    } else if (button.classList.contains('card-btn-fork')) {
      e.preventDefault();
      if (!currentUser) {
        postLoginAction = { type: 'forkById', projectId };
        openthe('log');
      } else {
        forkProject(projectId);
      }
    }
  };
}

async function loadExplorationById(projectId) {
  const docSnap = await getDoc(doc(db, 'projects', projectId));
  if (!docSnap.exists() || docSnap.data().status !== 'public') {
    showToast('Cannot view this project');
    return;
  }
  const data = docSnap.data();
  loadProjectForExploration(projectId, data);
}

    function showToast(msg) {
      const t = document.getElementById('toast');
      t.textContent = msg;
      t.classList.add('show');
      setTimeout(() => t.classList.remove('show'), 2500);
    }

    function openModal(title, placeholder, confirmText, cb) {
      document.getElementById('modal-title').textContent = title;
      document.getElementById('modal-input').value = '';
      document.getElementById('modal-input').placeholder = placeholder;
      document.getElementById('modal-confirm-btn').textContent = confirmText;
      document.getElementById('modal-overlay').style.display = 'block';
      document.getElementById('modal-box').style.display = 'block';
      document.getElementById('modal-input').focus();
      modalCallback = cb;
    }

    function closeModal() {
      document.getElementById('modal-overlay').style.display = 'none';
      document.getElementById('modal-box').style.display = 'none';
      modalCallback = null;
    }
    window.closeModal = closeModal;

    document.getElementById('modal-confirm-btn').addEventListener('click', () => {
      const val = document.getElementById('modal-input').value.trim();
      if (modalCallback && val) modalCallback(val);
    });

    document.getElementById('modal-input').addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        const val = document.getElementById('modal-input').value.trim();
        if (modalCallback && val) modalCallback(val);
      }
    });

    function getFileIcon(name) {
      if (name.endsWith('.html')) return '<i class="fab fa-html5 fi-html"></i>';
      if (name.endsWith('.css')) return '<i class="fab fa-css3-alt fi-css"></i>';
      if (name.endsWith('.js')) return '<i class="fab fa-js fi-js"></i>';
      return '<i class="fa fa-file"></i>';
    }

    function getFileMode(name) {
      if (name.endsWith('.html')) return 'htmlmixed';
      if (name.endsWith('.css')) return 'css';
      if (name.endsWith('.js')) return 'javascript';
      return 'htmlmixed';
    }

    function getCMTheme() {
      return editorTheme === 'dark' ? 'dracula' : 'default';
    }

    function syncActiveContent() {
      if (activeTab && editorInstances[activeTab]) {
        const file = projectFiles.find(f => f.filename === activeTab);
        if (file) file.content = editorInstances[activeTab].getValue();
      }
    }

    function renderFileTree() {
      syncActiveContent();
      const tree = document.getElementById('file-tree');
      tree.innerHTML = '';
      projectFiles.forEach(f => {
        const item = document.createElement('div');
        item.className = 'file-item' + (activeTab === f.filename ? ' active' : '');
        item.innerHTML = `${getFileIcon(f.filename)}<span>${f.filename}</span><button class="file-del" onclick="deleteFileFromProject('${f.filename}')"><i class="fa fa-times"></i></button>`;
        item.onclick = (e) => {
          if (e.target.closest('.file-del')) return;
          openFileInEditor(f.filename);
        };
        tree.appendChild(item);
      });
    }

    function renderTabs() {
      const tabs = document.getElementById('editor-tabs');
      tabs.innerHTML = '';
      openTabs.forEach(name => {
        const tab = document.createElement('div');
        tab.className = 'editor-tab' + (activeTab === name ? ' active' : '');
        tab.innerHTML = `${getFileIcon(name)} ${name}`;
        tab.onclick = () => switchTab(name);
        tabs.appendChild(tab);
      });
    }

    function openFileInEditor(filename) {
      syncActiveContent();
      if (!openTabs.includes(filename)) openTabs.push(filename);
      activeTab = filename;
      renderTabs();
      renderFileTree();
      renderEditorContent();
    }

    function switchTab(filename) {
      syncActiveContent();
      activeTab = filename;
      renderTabs();
      renderFileTree();
      renderEditorContent();
    }

    function buildAndRender(iframe) {
      const htmlFile = projectFiles.find(f => f.filename === 'index.html');
      const cssFiles = projectFiles.filter(f => f.filename.endsWith('.css'));
      const jsFiles = projectFiles.filter(f => f.filename.endsWith('.js'));

      let htmlContent = htmlFile ? htmlFile.content : '<html><body></body></html>';

      const combinedCss = cssFiles.map(f => f.content).join('\n');
      const combinedJs = jsFiles.map(f => f.content).join('\n');

      const parser = new DOMParser();
      const parsedDoc = parser.parseFromString(htmlContent, 'text/html');

      const styleTag = parsedDoc.createElement('style');
      styleTag.textContent = combinedCss;
      parsedDoc.head.appendChild(styleTag);

      const scriptTag = parsedDoc.createElement('script');
      scriptTag.textContent = combinedJs;
      parsedDoc.body.appendChild(scriptTag);

      iframe.srcdoc = '<!DOCTYPE html>\n' + parsedDoc.documentElement.outerHTML;
    }

    function updateSplitPreview() {
      const frame = document.getElementById('split-preview-frame');
      if (frame) buildAndRender(frame);
    }

    function makeCMInstance(container, filename) {
      const file = projectFiles.find(f => f.filename === filename);
      if (!file) return null;
      container.innerHTML = '';
      const wrapper = document.createElement('div');
      wrapper.style.height = '100%';
      container.appendChild(wrapper);
const cm = CodeMirror(wrapper, {
  value: file.content || '',
  mode: getFileMode(filename),
  theme: getCMTheme(),

  lineNumbers: true,
  lineWrapping: true,

  indentUnit: 2,
  tabSize: 2,
  indentWithTabs: false,
  smartIndent: true,

  inputStyle: 'textarea', 
  spellcheck: false,

  undoDepth: 300,
  historyEventDelay: 300,

  cursorBlinkRate: 500,

  styleActiveLine: true,

  matchBrackets: true,
  autoCloseBrackets: true,
  autoCloseTags: true,

  showCursorWhenSelecting: true,

  electricChars: true,

  viewportMargin: 20,
  scrollbarStyle: 'native',

  dragDrop: true,

  highlightSelectionMatches: {
    showToken: /\w/,
    annotateScrollbar: false
  },

  lint: true,

  hintOptions: {
    completeSingle: false
  },


  extraKeys: {
    "Ctrl-Space": "autocomplete",
    "Ctrl-F": "findPersistent",
    "Ctrl-H": "replace",
    "Ctrl-/": "toggleComment",
    "Ctrl-Z": "undo",
    "Ctrl-Y": "redo",
    "Tab": cm => cm.execCommand("insertSoftTab")
  }
});
      cm.setSize('100%', '100%');
      cm.on('change', () => {
        file.content = cm.getValue();
        if (editorMode === 'split') updateSplitPreview();
      });
      setTimeout(() => cm.refresh(), 100);
      editorInstances[filename] = cm;
      return cm;
    }

    function renderEditorContent() {
      const content = document.getElementById('editor-content');

      if (editorMode === 'split') {
        content.innerHTML = '<div class="editor-split"><div class="split-left" id="split-code-area"></div><div class="split-right"><iframe id="split-preview-frame" sandbox="allow-scripts allow-same-origin"></iframe></div></div>';
        const area = document.getElementById('split-code-area');
        if (activeTab) makeCMInstance(area, activeTab);
        updateSplitPreview();
        return;
      }

      if (editorMode === 'preview') {
        content.innerHTML = '<iframe id="preview-only-frame" style="width:100%;height:100%;border:none;" sandbox="allow-scripts allow-same-origin"></iframe>';
        buildAndRender(document.getElementById('preview-only-frame'));
        return;
      }

      content.innerHTML = '';
      if (!activeTab) return;
      makeCMInstance(content, activeTab);
    }

    function runPreview() {
      syncActiveContent();
      switchMode('preview');
    }

    window.runPreview = runPreview;

    window.editorUndo = function() {
      if (activeTab && editorInstances[activeTab]) {
        editorInstances[activeTab].undo();
        editorInstances[activeTab].focus();
      }
    };

    window.editorRedo = function() {
      if (activeTab && editorInstances[activeTab]) {
        editorInstances[activeTab].redo();
        editorInstances[activeTab].focus();
      }
    };

    window.toggleEditorTheme = function() {
      editorTheme = editorTheme === 'dark' ? 'light' : 'dark';
      const pill = document.getElementById('theme-pill');
      const label = pill.querySelector('.theme-pill-label');
      pill.setAttribute('data-theme', editorTheme);
      label.textContent = editorTheme;

      const editorView = document.getElementById('editor-view');
      if (editorTheme === 'light') {
        editorView.classList.add('editor-view-light');
      } else {
        editorView.classList.remove('editor-view-light');
      }

      Object.values(editorInstances).forEach(cm => {
        cm.setOption('theme', getCMTheme());
      });

      const splitFrame = document.getElementById('split-preview-frame');
      if (splitFrame) updateSplitPreview();
    };

    window.switchMode = function(mode) {
      syncActiveContent();
      editorMode = mode;
      document.getElementById('mode-code').classList.toggle('active', mode === 'code');
      document.getElementById('mode-split').classList.toggle('active', mode === 'split');
      document.getElementById('mode-preview').classList.toggle('active', mode === 'preview');
      editorInstances = {};
      renderEditorContent();
    };

    window.promptAddFile = function() {
      openModal('New File', 'e.g. style.css', 'Add', (name) => {
        if (!name.endsWith('.html') && !name.endsWith('.css') && !name.endsWith('.js')) {
          showToast('Only .html, .css, .js files allowed');
          return;
        }
        if (projectFiles.find(f => f.filename === name)) {
          showToast('File already exists');
          return;
        }
        projectFiles.push({ filename: name, content: '' });
        closeModal();
        renderFileTree();
        openFileInEditor(name);
        showToast('File added');
      });
    };

    window.deleteFileFromProject = function(name) {
      if (projectFiles.length <= 1) { showToast("Can't delete the only file");
      
      return; 
        
      }
      projectFiles = projectFiles.filter(f => f.filename !== name);
      openTabs = openTabs.filter(t => t !== name);
      if (activeTab === name) activeTab = openTabs[0] || null;
      delete editorInstances[name];
      renderFileTree();
      renderTabs();
      renderEditorContent();
      showToast('File removed');
    };

async function saveProject() {
  if (!currentUser || !currentProject) return;
  if (explorationMode) {
    showToast('Sign in to save and keep your changes');
    return;
  }
  syncActiveContent();
  const btn = document.getElementById('save-btn');
  btn.innerHTML = '<span class="loader"></span>';
  btn.disabled = true;
  try {
    await setDoc(doc(db, 'projects', currentProject.id), {
      name: currentProject.name,
      uid: currentUser.uid,
      status: currentProject.status || 'private',
      files: projectFiles,
      updatedAt: Date.now()
    });
    showToast('Saved!');
  } catch (e) {
    showToast('Save failed: ' + e.message);
  }
  btn.innerHTML = '<i class="fa fa-save"></i> Save';
  btn.disabled = false;
}

    window.saveProject = saveProject;

let feedSeen = new Set();
let feedLastDoc = null;
let feedLoading = false;
let feedHasMore = true;
let currentFeedSearch = ''; 

async function fetchFeedBatch(isInitial = false, searchTerm = '') {
  if (feedLoading) return;
  feedLoading = true;

  const grid = document.getElementById('album-grid');
  if (isInitial) {
    grid.innerHTML = '<p style="color:var(--muted);padding:1rem">Loading feed...</p>';
    feedSeen.clear();
    feedLastDoc = null;
    feedHasMore = true;
  }

  try {
    let q = query(
      collection(db, 'projects'),
      where('status', '==', 'public')
    );
    if (searchTerm) {
      q = query(q, where('name', '>=', searchTerm), where('name', '<=', searchTerm + '\uf8ff'));
    }
    q = query(q, orderBy('name'), limit(10));
    if (!isInitial && feedLastDoc) {
      q = query(q, startAfter(feedLastDoc));
    }

    const snap = await getDocs(q);
    if (snap.empty) {
      feedHasMore = false;
      if (isInitial) grid.innerHTML = '<div class="empty-state"><i class="fa fa-rss"></i><p>No projects yet.</p></div>';
      return;
    }

    feedLastDoc = snap.docs[snap.docs.length - 1];

    // Filter seen + ranking (exactly as before)
    let newDocs = snap.docs.filter(doc => !feedSeen.has(doc.id));
    if (newDocs.length === 0) {
      feedSeen.clear();
      newDocs = snap.docs;
    }

    const ranked = [];
    for (const docSnap of newDocs) {
      const data = docSnap.data();
      const likes = data.likes || 0;
      const views = data.views || 0;
      const forks = data.forks || 0;
      const baseScore = (likes * 0.3) + (views * 0.2) + (forks * 0.3);
      const randomFactor = Math.random() * 0.5;
      const finalScore = baseScore + randomFactor;
      ranked.push({ id: docSnap.id, data, finalScore });
    }
    ranked.sort((a, b) => b.finalScore - a.finalScore);

    if (isInitial) grid.innerHTML = '';

    for (const item of ranked) {
      const data = item.data;
      feedSeen.add(item.id);

      // ── build srcdoc for live preview ──
      const files = data.files || [];
      const htmlFile = files.find(f => f.filename === 'index.html');
      const cssFiles = files.filter(f => f.filename.endsWith('.css'));
      const jsFiles = files.filter(f => f.filename.endsWith('.js'));

      let htmlContent = htmlFile ? htmlFile.content : '<html><body></body></html>';
      const combinedCss = cssFiles.map(f => f.content).join('\n');
      const combinedJs = jsFiles.map(f => f.content).join('\n');
      const parser = new DOMParser();
      const parsedDoc = parser.parseFromString(htmlContent, 'text/html');
      if (combinedCss) {
        const styleTag = parsedDoc.createElement('style');
        styleTag.textContent = combinedCss;
        parsedDoc.head.appendChild(styleTag);
      }
      if (combinedJs) {
        const scriptTag = parsedDoc.createElement('script');
        scriptTag.textContent = combinedJs;
        parsedDoc.body.appendChild(scriptTag);
      }
      const srcdoc = '<!DOCTYPE html>\n' + parsedDoc.documentElement.outerHTML;

      // ── user info ──
      const userProfile = await loadProfile(data.uid);
      const username = (userProfile && userProfile.username) ? userProfile.username : 'anonymous';
      const avatar = (userProfile && userProfile.profilePic) || '';
      const avatarHTML = avatar
        ? `<img src="${avatar}" style="width:24px;height:24px;border-radius:50%;object-fit:cover;vertical-align:middle;margin-right:4px;">`
        : '<i class="fa fa-user-circle"></i>';

      // ── build card ──
      const card = document.createElement('div');
      card.className = 'feed-item';
      card.dataset.projectId = item.id;

      card.innerHTML = `

        <iframe class="feed-preview"
          sandbox="allow-scripts allow-same-origin"
          srcdoc="${srcdoc.replace(/"/g, '&quot;')}"></iframe>

        <!-- actions bar -->
        <div class="feed-actions">
          <div id="crontol">

          <div style="display:flex;align-items:center;gap:6px;">
            ${avatarHTML}
            <span class="profile-username" data-uid="${data.uid}"
              onclick="openUserProfile('${data.uid}')">${username}</span>
          </div>
          <button class="interact-btn like-btn" onclick="toggleLike('${item.id}')">
            <i class="fa fa-heart"></i> <span class="like-count">${data.likes || 0}</span>
          </button>
          <button class="interact-btn dislike-btn" onclick="toggleDislike('${item.id}')">
            <i class="fa fa-thumbs-down"></i> <span class="dislike-count">${data.dislikes || 0}</span>
          </button>
          <button class="interact-btn comment-btn" onclick="openComments('${item.id}')">
            <i class="fa fa-comment"></i> <span class="comment-count">${data.commentCount || 0}</span>
          </button>
          <span class="feed-stat"><i class="fa fa-eye"></i> ${data.views || 0}</span>
          <span class="feed-stat"><i class="fa fa-code-fork"></i> ${data.forks || 0}</span>
          <button class="card-btn card-btn-fork" onclick="forkProject('${item.id}')">Fork</button>
          <button class="card-btn card-btn-view" onclick="previewProject('${item.id}')">View</button>
          </div>
        </div>
      `;
      grid.appendChild(card);
      
      const initialStatus = getUserLikeStatus(data);
  updateCardCounts(item.id, {
    likes: data.likes || 0,
    dislikes: data.dislikes || 0,
    status: initialStatus
  });
      
    }

    feedHasMore = snap.docs.length === 10;
  } catch (e) {
    console.error(e);
    if (isInitial) grid.innerHTML = '<p style="color:red;">Error loading feed</p>';
  } finally {
    feedLoading = false;
    document.getElementById('skeleton-overlay').style.display = 'none';
  }
}


async function loadDashboard() {
  const grid = document.getElementById('album-grid');
  grid.innerHTML = '<p style="color:var(--muted);padding:1rem">Loading...</p>';
  try {
    const q = query(collection(db, 'projects'), where('uid', '==', currentUser.uid));
    const snap = await getDocs(q);
    grid.innerHTML = '';
    if (snap.empty) {
      grid.innerHTML = '<div class="empty-state"><i class="fa fa-folder-open"></i><p>No projects yet. Hit <strong>New</strong> to start.</p></div>';
    } else {
      snap.forEach(d => {
        const data = d.data();
        const card = document.createElement('div');
        card.className = 'project-card';
        card.innerHTML = `
          <div class="project-card-icon"><i class="fa fa-code"></i></div>
          <h3>${data.name}</h3>
          <p>${(data.files || []).length} file(s)</p>
          <div class="card-actions">
            <button class="card-btn card-btn-edit" onclick="openEditor('${d.id}')">Edit</button>
            <button class="card-btn card-btn-view" onclick="previewProject('${d.id}')">View</button>
            <button class="card-btn card-btn-del" onclick="confirmDeleteProject('${d.id}', '${data.name}')">Del</button>
          </div>
        `;
        grid.appendChild(card);
      });
    }
  } catch (e) {
    grid.innerHTML = '<p style="color:red;padding:1rem">Error loading projects</p>';
  }
  // Hide skeleton after loading
  document.getElementById('skeleton-overlay').style.display = 'none';
}

window.openEditor = async function(projectId) {
  const snap = await getDoc(doc(db, 'projects', projectId));
  if (!snap.exists()) {
    showToast('Project not found'); 
    return; 
    
  }
  const data = snap.data();
  
  currentProject = { 
    id: projectId, 
    name: data.name, 
    status: data.status || 'private' 
  };
  
  projectFiles = data.files || [{ filename: 'index.html', content: '<h1>Hello World</h1>' }];
  openTabs = projectFiles.length > 0 ? [projectFiles[0].filename] : [];
  activeTab = openTabs[0] || null;
  editorInstances = {};
  editorMode = 'code';

  const editorView = document.getElementById('editor-view');
  editorView.classList.remove('editor-view-light');
  editorTheme = 'dark';
  const pill = document.getElementById('theme-pill');
  pill.setAttribute('data-theme', 'dark');
  pill.querySelector('.theme-pill-label').textContent = 'dark';

  document.getElementById('editor-project-name').textContent = data.name;
  document.getElementById('mode-code').classList.add('active');
  document.getElementById('mode-split').classList.remove('active');
  document.getElementById('mode-preview').classList.remove('active');

  document.getElementById('dashboard-view').style.display = 'none';
  document.getElementById('editor-view').style.display = 'flex';

  // --- Create status select in nav bar ---
  const existingSelect = document.getElementById('global-status-select');
  if (existingSelect) existingSelect.remove();

  const selectWrapper = document.createElement('div');
  selectWrapper.id = 'global-status-select';
  selectWrapper.style.display = 'inline-flex';
  selectWrapper.style.alignItems = 'center';
  selectWrapper.style.marginLeft = '15px';
  selectWrapper.style.gap = '6px';

  const icon = document.createElement('i');
  icon.id = 'status-icon';
  icon.className = 'fa ' + (currentProject.status === 'public' ? 'fa-globe' : 'fa-lock');
  icon.style.color = '#1a1a1a';

  const select = document.createElement('select');
  select.id = 'project-status-select';
  select.style.background = 'rgba(255,255,255,0.15)';
  select.style.border = '1px solid rgba(0,0,0,0.15)';
  select.style.borderRadius = '20px';
  select.style.padding = '4px 8px';
  select.style.height = '30px';
  select.style.fontSize = '0.8rem';
  select.style.fontWeight = '700';
  select.style.color = '#1a1a1a';
  select.style.backdropFilter = 'blur(5px)';
  select.style.cursor = 'pointer';
  select.style.outline = 'none';

  select.innerHTML = `
    <option value="private" ${currentProject.status === 'private' ? 'selected' : ''}>Private</option>
    <option value="public" ${currentProject.status === 'public' ? 'selected' : ''}>Public</option>
  `;

  select.onchange = function() {
    const newStatus = this.value;
    document.getElementById('status-icon').className = 'fa ' + (newStatus === 'public' ? 'fa-globe' : 'fa-lock');
    updateProjectStatus(newStatus);
  };

  selectWrapper.appendChild(icon);
  selectWrapper.appendChild(select);

  const logo = document.getElementById('logo');
  logo.parentNode.insertBefore(selectWrapper, logo.nextSibling);
  // ---------------------------------------

  renderFileTree();
  renderTabs();
  renderEditorContent();
};

    window.previewProject = async function(projectId) {
      const snap = await getDoc(doc(db, 'projects', projectId));
      if (!snap.exists()) return;
      const data = snap.data();
      const files = data.files || [];
      const html = files.find(f => f.filename === 'index.html');
      const css = files.find(f => f.filename.endsWith('.css'));
      const js = files.find(f => f.filename.endsWith('.js'));

      let base = html ? html.content : '<html><body></body></html>';
      if (css) base = base.replace('</head>', `<style>${css.content}</style></head>`);
      if (js) base = base.replace('</body>', `<script>${js.content}<\/script></body>`);

      document.getElementById('fullscreen-iframe').srcdoc = base;
      document.getElementById('fullscreen-view').style.display = 'block';
      document.getElementById('nav').style.display = 'none';
    };

    window.confirmDeleteProject = function(id, name) {
      openModal(`Delete "${name}"?`, '', 'Yes, Delete', async (val) => {
        if (val.toLowerCase() === 'yes' || val.toLowerCase() === 'delete' || val) {
          await deleteDoc(doc(db, 'projects', id));
          closeModal();
          showToast('Deleted');
          loadDashboard();
        }
      });
      document.getElementById('modal-input').placeholder = 'Type anything to confirm';
    };

window.promptNewProject = function() {
  // Create a custom modal with two options
  const overlay = document.getElementById('modal-overlay');
  const modalBox = document.getElementById('modal-box');
  
  // Change modal content for project type selection
  document.getElementById('modal-title').textContent = 'New Project';
  document.getElementById('modal-input').style.display = 'none';
  
  const confirmBtn = document.getElementById('modal-confirm-btn');
  confirmBtn.style.display = 'none';
  
  // Create option buttons if not already present
  let optionsDiv = document.getElementById('new-project-options');
  if (!optionsDiv) {
    optionsDiv = document.createElement('div');
    optionsDiv.id = 'new-project-options';
    optionsDiv.style.display = 'flex';
    optionsDiv.style.gap = '10px';
    optionsDiv.style.marginTop = '15px';
    modalBox.querySelector('.modal-btns').before(optionsDiv);
  }
  
  optionsDiv.innerHTML = `
    <button class="modal-option-btn" id="empty-project-btn" style="flex:1; background:#f0f0f0; border:none; border-radius:10px; padding:12px; font-weight:700; cursor:pointer;">
      <i class="fa fa-file"></i> Empty
    </button>
    <button class="modal-option-btn" id="template-project-btn" style="flex:1; background:#e8f8ef; border:none; border-radius:10px; padding:12px; font-weight:700; cursor:pointer;">
      <i class="fa fa-copy"></i> From Template
    </button>
  `;
  
  const cancelBtn = document.querySelector('.modal-cancel');
  cancelBtn.onclick = function() {
    closeModal();
    document.getElementById('modal-input').style.display = 'block';
    confirmBtn.style.display = 'block';
    if (optionsDiv) optionsDiv.innerHTML = '';
  };
  
  document.getElementById('empty-project-btn').onclick = () => {
    closeModal();
    document.getElementById('modal-input').style.display = 'block';
    confirmBtn.style.display = 'block';
    optionsDiv.innerHTML = '';
    openModal('New Project', 'e.g. my-portfolio', 'Create', async (name) => {
      await createEmptyProject(name);
    });
  };
  
  document.getElementById('template-project-btn').onclick = () => {
    closeModal();
    document.getElementById('modal-input').style.display = 'block';
    confirmBtn.style.display = 'block';
    optionsDiv.innerHTML = '';
    openModal('Project Name', 'e.g. my-fork', 'Create', async (name) => {
      showToast('Coming soon: pick a template from public projects');

    });
  };
  
  overlay.style.display = 'block';
  modalBox.style.display = 'block';
};
//backtttt
window.backToDashboard = function() {
  syncActiveContent();
  const selectEl = document.getElementById('global-status-select');
  if (selectEl) selectEl.remove();
  removeExplorationElements();
  document.getElementById('editor-view').style.display = 'none';
  if (explorationMode) {
    explorationMode = false;
    if (currentUser) {
      document.getElementById('dashboard-view').style.display = 'block';
      resetDashboardHeader();
      loadDashboard();
    } else {
      document.getElementById('landing-page').style.display = 'block';
      document.getElementById('nav').style.display = 'flex';
    }
  } else {
    document.getElementById('dashboard-view').style.display = 'block';
    resetDashboardHeader();
    loadDashboard();
  }
  currentProject = null;
  editorInstances = {};
};

// Also add this small reset helper
function resetDashboardHeader() {
  document.querySelector('.dash-header h2').textContent = 'My Projects';
  document.querySelector('.twobtn').style.display = 'flex';
  document.getElementById('albumSearch').style.display = 'block';
  document.getElementById('globalSearch').style.display = 'none';
  
  const grid = document.getElementById('album-grid');
  grid.classList.remove('snap-feed');
}

    window.openthe = function(m) {
      document.getElementById('overlay').style.display = 'block';
      if (m === 'sign') {
        document.getElementById('signer').style.display = 'block';
        document.getElementById('loger').style.display = 'none';
      } else {
        document.getElementById('loger').style.display = 'block';
        document.getElementById('signer').style.display = 'none';
      }
    };

    window.closeAll = function() {
      document.getElementById('signer').style.display = 'none';
      document.getElementById('loger').style.display = 'none';
      document.getElementById('overlay').style.display = 'none';
    };

    window.togglePass = function(id, icon) {
      const input = document.getElementById(id);
      if (input.type === 'password') {
        input.type = 'text';
        icon.classList.replace('fa-eye', 'fa-eye-slash');
      } else {
        input.type = 'password';
        icon.classList.replace('fa-eye-slash', 'fa-eye');
      }
    };

    window.handleSignUp = async function() {
      const email = document.getElementById('sign-email').value;
      const pass = document.getElementById('sign-pass').value;
      try {
        await createUserWithEmailAndPassword(auth, email, pass);
        closeAll();
        showToast('Account created!');
      } catch (e) {
        showToast(e.message);
      }
    };

    window.handleLogin = async function() {
      const email = document.getElementById('log-email').value;
      const pass = document.getElementById('log-pass').value;
      try {
        await signInWithEmailAndPassword(auth, email, pass);
        closeAll();
        showToast('Welcome back!');
      } catch (e) {
        showToast(e.message);
      }
    };

    window.logMeOut = async function() {
      await signOut(auth);
      location.reload();
    };

    async function checkSiteParam(user) {
  if (!siteParam) return false;
  const q = query(collection(db, 'projects'), where('name', '==', siteParam));
  const snap = await getDocs(q);
  if (snap.empty) {
    showNotFoundPage();
    return false;
  }
  // NOW you have snap.docs[0].id
  const projectRef = doc(db, 'projects', snap.docs[0].id);
  await updateDoc(projectRef, { views: increment(1) });
  
  const data = snap.docs[0].data();
      const files = data.files || [];
      const html = files.find(f => f.filename === 'index.html');
      const css = files.find(f => f.filename.endsWith('.css'));
      const js = files.find(f => f.filename.endsWith('.js'));

      let base = html ? html.content : '<html><body><h1>Empty project</h1></body></html>';
      if (css) base = base.replace('</head>', `<style>${css.content}</style></head>`);
      if (js) base = base.replace('</body>', `<script>${js.content}<\/script></body>`);

      document.getElementById('fullscreen-iframe').srcdoc = base;
      document.getElementById('fullscreen-view').style.display = 'block';
      document.getElementById('nav').style.display = 'none';
      document.getElementById('landing-page').style.display = 'none';
      document.getElementById('dashboard-view').style.display = 'none';
      return true;
    }

let initialAuthCheckDone = false;


onAuthStateChanged(auth, async (user) => {
  currentUser = user;

  if (!initialAuthCheckDone) {
    initialAuthCheckDone = true;
    document.getElementById('skeleton-overlay').style.display = 'none';
  }

  hideNotFoundPage();
  const navButtons = document.getElementById('buttons');
  const landing = document.getElementById('landing-page');
  const dash = document.getElementById('dashboard-view');
  const editorView = document.getElementById('editor-view');
  const fullscreen = document.getElementById('fullscreen-view');

  const viewParam = params.get('view');
  const forkParam = params.get('fork');
  const searchParam = params.get('search');

  let handled = false;

  if (!handled && siteParam) {
    handled = await checkSiteParam(user);
  }

  if (!handled && viewParam) {
    await handleViewParam(viewParam);
    handled = true;
  }

  if (!handled && forkParam) {
    await handleForkParam(forkParam, user);
    handled = true;
  }

  if (!handled && searchParam) {
    handleSearchParam(searchParam);
    handled = true;
  }

  if (!handled) {
    if (user) {
      landing.style.display = 'none';
      dash.style.display = 'block';
      editorView.style.display = 'none';
      fullscreen.style.display = 'none';
      navButtons.innerHTML = `
  <button onclick="logMeOut()" id="logout">Log Out</button>
  <button id="shorts" onclick="openShortsFeed()"><i class="fa fa-infinity"></i></button>
  <button id="home-btn" onclick="goHome()"><i class="fa fa-home"></i></button>
  <button type="submit" id="openp" onclick="openProfile()"><i class="fas fa-user-circle"></i></button>
         `;
      loadDashboard();
    } else {
      landing.style.display = 'block';
      dash.style.display = 'none';
      editorView.style.display = 'none';
      fullscreen.style.display = 'none';
      navButtons.innerHTML = `
        <button id="sign" onclick="openthe('sign')">sign in</button>
        <button id="log" onclick="openthe('log')">log in</button>
      `;
    }
  }

  if (postLoginAction && user) {
    const action = postLoginAction;
    postLoginAction = null;
    if (action.type === 'fork') {
      await autoForkAndOpen(action.projectName);
    } else if (action.type === 'forkById') {
      await forkProject(action.projectId);
    }
  }
});
window.updateProjectStatus = function(newStatus) {
  if (!currentProject) {
    showToast('No project open');
    return;
  }
  currentProject.status = newStatus;
  showToast(`Project is now ${newStatus}`);
  saveProject(); // Auto-save the change
};
    window.toggleGuide = function() {
  
  const existingGuide = document.getElementById('custom-guide-box');
  if (existingGuide) {
    existingGuide.remove();
    return;
  }

  const guideBox = document.createElement('div');
  guideBox.id = 'custom-guide-box';
  
  Object.assign(guideBox.style, {
    position: 'fixed',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    backgroundColor: 'white',
    padding: '25px',
    borderRadius: '15px',
    boxShadow: '0 10px 30px rgba(0,0,0,0.2)',
    zIndex: '10002',
    maxWidth: '350px',
    width: '90%',
    textAlign: 'center',
    fontFamily: "'Inter', sans-serif"
  });

  const projectName = (currentProject ? currentProject.name : "your-site-name");
  guideBox.innerHTML = `
    <h3 style="margin-bottom: 15px;"> Quick Guide</h3>
    <p style="font-size: 14px; color: #444; margin-bottom: 10px;">
    didn't made with AI, got bug fixed with AI
      To view your site live, use this link:
    </p>
    <div style="background: #f1f5f9; padding: 10px; border-radius: 8px; font-family: monospace; font-size: 13px; margin-bottom: 20px; word-break: break-all;">
      taro.page.gd/?site=${projectName}
    </div>
    <div style="margin-bottom: 20px;">
      <p style="font-size: 13px; color: #888; margin-bottom: 10px;">Connect with us:</p>
      <a href="https://github.com/mahir-g9/taro" target="_blank" style="margin: 0 10px; color: #333; font-size: 20px;"><i class="fab fa-github"></i></a>
      <a href="https://youtube.com/@Mahir_YT99" target="_blank" style="margin: 0 10px; color: #ff0000; font-size: 20px;"><i class="fab fa-youtube"></i></a>
    </div>

    <button id="close-guide" style="width: 100%; background: black;height: 50px; color: white !important; border: none; padding: 10px; border-radius: 8px; cursor: pointer; font-weight: bold;">Got it!</button>
  `;

  document.body.appendChild(guideBox);

  document.getElementById('close-guide').onclick = function() {
    guideBox.remove();
  };
};

window.filterProjects = function() {
  const term = document.getElementById('albumSearch').value.toLowerCase();
  const cards = document.querySelectorAll('.project-card');
  
  cards.forEach(card => {
    const titleElement = card.querySelector('h3');
    const originalText = titleElement.textContent;
    const lowerText = originalText.toLowerCase();

    if (term && lowerText.includes(term)) {
      card.style.display = "block";
      
      const start = lowerText.indexOf(term);
      const end = start + term.length;
      const highlighted = originalText.substring(0, start) + 
          `<mark style="background: yellow; color: black; padding: 0 2px; border-radius: 2px;">` + 
          originalText.substring(start, end) + `</mark>` + 
          originalText.substring(end);
      titleElement.innerHTML = highlighted;
    } else {
      titleElement.innerHTML = originalText; 
      card.style.display = term ? "none" : "block"; 
    }
  });
};

window.searchGlobalProjects = async function() {
  const term = document.getElementById('globalSearch').value.trim().toLowerCase();
  if (term.length < 2) {
    // Back to default feed
    currentFeedSearch = '';
    await fetchFeedBatch(true);
    return;
  }
  currentFeedSearch = term;
  await fetchFeedBatch(true, term);
};
window.forkProject = async function(sourceProjectId) {
  if (!currentUser) {
    showToast('Please log in first');
    return;
  }
  
  const snap = await getDoc(doc(db, 'projects', sourceProjectId));
  if (!snap.exists()) {
    showToast('Source project not found');
    return;
  }
  
  const sourceData = snap.data();
  const sourceName = sourceData.name;
  
  // Prompt for new project name
  openModal(`Fork "${sourceName}"`, 'my-fork', 'Fork', async (newName) => {
    const cleanName = newName.toLowerCase().replace(/[^a-z0-9-_]/g, '-');
    
    // Check if name already exists for this user
    const q = query(collection(db, 'projects'), where('name', '==', cleanName), where('uid', '==', currentUser.uid));
    const existing = await getDocs(q);
    if (!existing.empty) {
      showToast('You already have a project with that name');
      return;
    }
    
    const newId = cleanName + '-' + Date.now();
    
    // Copy files from source
    const sourceFiles = sourceData.files || [{ filename: 'index.html', content: '<h1>Empty</h1>' }];
    
    await setDoc(doc(db, 'projects', newId), {
      name: cleanName,
      uid: currentUser.uid,
      status: 'private',
      files: sourceFiles,
      likes: 0,
      dislikes: 0,
      likesBy: [],
      dislikesBy: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      forkedFrom: sourceProjectId
    });
    
    closeModal();
    showToast('Project forked!');
    await loadDashboard();
    window.openEditor(newId);
  });
};

async function createEmptyProject(name) {
  const cleanName = name.toLowerCase().replace(/[^a-z0-9-_]/g, '-');
  const q = query(collection(db, 'projects'), where('name', '==', cleanName), where('uid', '==', currentUser.uid));
  const snap = await getDocs(q);
  if (!snap.empty) { showToast('Name already taken'); return; }
  
  const newId = cleanName + '-' + Date.now();
  await setDoc(doc(db, 'projects', newId), {
    name: cleanName,
    uid: currentUser.uid,
    status: 'private',
    files: [
      { filename: 'index.html', content: '<!DOCTYPE html>\n<html>\n<head>\n  <meta charset="UTF-8">\n  <title>' + cleanName + '</title>\n</head>\n<body>\n  <h1>Hello World</h1>\n</body>\n</html>' }
    ],
    likes: 0,
  dislikes: 0,
  likesBy: [],
  dislikesBy: [],
    forks: 0,
    createdAt: Date.now(),
    updatedAt: Date.now()
  });
  closeModal();
  showToast('Empty project created!');
  await loadDashboard();
  window.openEditor(newId);
}


function initInfiniteScroll() {
  const sentinel = document.getElementById('scroll-sentinel');
  if (!sentinel) return;
  
  const observer = new IntersectionObserver(async (entries) => {
    if (entries[0].isIntersecting && !feedLoading && feedHasMore) {
      await fetchFeedBatch(false, currentFeedSearch);
    }
  }, { rootMargin: '100px' });
  
  observer.observe(sentinel);
}


// ---------- LIKE / DISLIKE SYSTEM ----------

function getUserLikeStatus(data) {
  const uid = currentUser?.uid;
  if (!uid) return null;
  if (data.likesBy && data.likesBy.includes(uid)) return 'liked';
  if (data.dislikesBy && data.dislikesBy.includes(uid)) return 'disliked';
  return null;
}

// ---------- LIKE / DISLIKE SYSTEM (FIXED) ----------

window.toggleLike = async function(projectId) {
  if (!currentUser) { showToast('Login first'); return; }
  const ref = doc(db, 'projects', projectId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const data = snap.data();
  const uid = currentUser.uid;
  const status = getUserLikeStatus(data);

  let newLikes = data.likes || 0;
  let newDislikes = data.dislikes || 0;
  const updates = {};

  // Determine final status explicitly
  let newStatus;
  if (status === 'liked') {
    // Unlike
    newLikes--;
    newStatus = 'none';
    updates.likes = increment(-1);
    updates.likesBy = arrayRemove(uid);
  } else if (status === 'disliked') {
    // Switch from dislike → like
    newDislikes--;
    newLikes++;
    newStatus = 'liked';
    updates.dislikes = increment(-1);
    updates.dislikesBy = arrayRemove(uid);
    updates.likes = increment(1);
    updates.likesBy = arrayUnion(uid);
  } else {
    // New like
    newLikes++;
    newStatus = 'liked';
    updates.likes = increment(1);
    updates.likesBy = arrayUnion(uid);
  }

  await updateDoc(ref, updates);
  updateCardCounts(projectId, {
    likes: newLikes,
    dislikes: newDislikes,
    status: newStatus
  });
};

window.toggleDislike = async function(projectId) {
  if (!currentUser) { showToast('Login first'); return; }
  const ref = doc(db, 'projects', projectId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const data = snap.data();
  const uid = currentUser.uid;
  const status = getUserLikeStatus(data);

  let newLikes = data.likes || 0;
  let newDislikes = data.dislikes || 0;
  const updates = {};

  let newStatus;
  if (status === 'disliked') {
    // Remove dislike
    newDislikes--;
    newStatus = 'none';
    updates.dislikes = increment(-1);
    updates.dislikesBy = arrayRemove(uid);
  } else if (status === 'liked') {
    // Switch from like → dislike
    newLikes--;
    newDislikes++;
    newStatus = 'disliked';
    updates.likes = increment(-1);
    updates.likesBy = arrayRemove(uid);
    updates.dislikes = increment(1);
    updates.dislikesBy = arrayUnion(uid);
  } else {
    // New dislike
    newDislikes++;
    newStatus = 'disliked';
    updates.dislikes = increment(1);
    updates.dislikesBy = arrayUnion(uid);
  }

  await updateDoc(ref, updates);
  updateCardCounts(projectId, {
    likes: newLikes,
    dislikes: newDislikes,
    status: newStatus
  });
};

function updateCardCounts(projectId, { likes, dislikes, status }) {
  const card = document.querySelector(`[data-project-id="${projectId}"]`);
  if (!card) return;

  const likeCountEl = card.querySelector('.like-count');
  const dislikeCountEl = card.querySelector('.dislike-count');
  const likeIcon = card.querySelector('.like-btn i');
  const dislikeIcon = card.querySelector('.dislike-btn i');

  if (likeCountEl) likeCountEl.textContent = likes;
  if (dislikeCountEl) dislikeCountEl.textContent = dislikes;

  if (likeIcon) {
    likeIcon.style.color = status === 'liked' ? '#e84040' : 'gray';
  }
  if (dislikeIcon) {
    dislikeIcon.style.color = status === 'disliked' ? '#00bcd4' : 'gray';
  }
}

let currentCommentProjectId = null;

window.openComments = function(projectId) {
  currentCommentProjectId = projectId;
  document.getElementById('comment-modal').style.display = 'flex';
  document.getElementById('comment-input').value = '';
  loadComments(projectId);
};

window.closeComments = function() {
  document.getElementById('comment-modal').style.display = 'none';
  currentCommentProjectId = null;
};

async function loadComments(projectId) {
  const list = document.getElementById('comments-list');
  list.innerHTML = '<p>Loading...</p>';
  try {
    const commentsRef = collection(db, 'projects', projectId, 'comments');
    const q = query(commentsRef, orderBy('timestamp', 'asc'));
    const snap = await getDocs(q);
    list.innerHTML = '';
    if (snap.empty) {
      list.innerHTML = '<p>No comments yet.</p>';
      return;
    }
    snap.forEach(doc => {
      const comment = doc.data();
      const div = document.createElement('div');
      div.style.marginBottom = '0.5rem';
      div.innerHTML = `
        <img src="${comment.profilePic || ''}" style="width:20px;height:20px;border-radius:50%;vertical-align:middle;">
        <strong>${comment.username || 'anonymous'}</strong>
        <span style="font-size:0.8rem;color:#888;">${new Date(comment.timestamp).toLocaleString()}</span>
        <p id="t" style="margin:0.2rem 0;">${comment.text.split("").reverse().join("")}</p>
      `;
      list.appendChild(div);
    });
  } catch (e) {
    list.innerHTML = '<p style="color:red;">Failed to load comments</p>';
  }
}

document.getElementById('post-comment-btn').addEventListener('click', async () => {
  const input = document.getElementById('comment-input');
  const text = input.value.trim().split("").reverse().join("");
  if (!text || !currentUser || !currentCommentProjectId) return;
  try {
    const profile = await loadProfile(currentUser.uid);
    const comment = {
      uid: currentUser.uid,
      username: profile?.username || 'anonymous',
      profilePic: profile?.profilePic || '',
      text,
      timestamp: Date.now()
    };
    await addDoc(collection(db, 'projects', currentCommentProjectId, 'comments'), comment);
    input.value = '';
    loadComments(currentCommentProjectId);
    // Update comment count on card
    updateCommentCount(currentCommentProjectId);
  } catch (e) {
    showToast('Failed to post comment');
  }
});

async function updateCommentCount(projectId) {
  const commentsRef = collection(db, 'projects', projectId, 'comments');
  const snap = await getDocs(commentsRef);
  const count = snap.size;
  const card = document.querySelector(`.project-card[data-project-id="${projectId}"]`);
  if (card) {
    card.querySelector('.comment-count').textContent = count;
  }
}

window.openShortsFeed = function() {
  if (!currentUser) return;  // optional: require login
  document.querySelector('.dash-header h2').textContent = 'Shorts Feed';
  document.querySelector('.twobtn').style.display = 'none';
  document.getElementById('albumSearch').style.display = 'none';
  document.getElementById('globalSearch').style.display = 'block';
  document.getElementById('globalSearch').value = '';
  document.getElementById('dashboard-view').style.display = 'block';
  document.getElementById('skeleton-overlay').style.display = 'flex';
  
  currentFeedSearch = '';
  fetchFeedBatch(true).then(() => {
    initInfiniteScroll();
    document.getElementById('skeleton-overlay').style.display = 'none';
  });
  
  const grid = document.getElementById('album-grid');
  grid.classList.add('snap-feed');
};


window.goHome = function() {
  if (!currentUser) {
    // Not logged in → go to landing page
    window.location.href = '/';
    return;
  }
  // Hide editor / fullscreen if open
  document.getElementById('editor-view').style.display = 'none';
  document.getElementById('fullscreen-view').style.display = 'none';
  document.getElementById('landing-page').style.display = 'none';
  document.getElementById('dashboard-view').style.display = 'block';
  resetDashboardHeader();
  loadDashboard();
};
window.addEventListener("popstate", function () {
  if (!confirm("Leave this page?")) {
    history.pushState(null, null, location.href);
  }
});

history.pushState(null, null, location.href);
window.addEventListener("beforeunload", function (e) {
  e.preventDefault();
  e.returnValue = "";
});
