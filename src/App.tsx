import React, { useState, useEffect } from 'react';
import { 
  Home, 
  ListMusic, 
  History as HistoryIcon, 
  Download, 
  Search, 
  Settings, 
  LogOut, 
  Play, 
  X,
  User,
  Heart,
  CheckCircle2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Video, Playlist, ViewState } from './types';
import YouTube from 'react-youtube';
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged, 
  signOut,
  User as FirebaseUser
} from 'firebase/auth';
import { 
  collection, 
  doc, 
  setDoc, 
  getDocs, 
  query, 
  orderBy, 
  limit, 
  deleteDoc,
  serverTimestamp,
  getDoc
} from 'firebase/firestore';
import { auth, db } from './firebase';

// --- Error Handling ---

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// --- Components ---

const Navbar = ({ activeView, setView, user, onLogin, onLogout }: 
  { activeView: ViewState, setView: (v: ViewState) => void, user: FirebaseUser | null, onLogin: () => void, onLogout: () => void }) => {
  return (
    <nav className="fixed left-0 top-0 h-full w-20 md:w-64 bg-white border-r border-slate-200 flex flex-col pt-8 pb-4 z-50">
      <div className="flex items-center gap-3 px-6 mb-12">
        <div className="w-8 h-8 bg-red-600 rounded-lg flex items-center justify-center shrink-0">
          <div className="w-0 h-0 border-t-[6px] border-t-transparent border-l-[10px] border-l-white border-b-[6px] border-b-transparent ml-1"></div>
        </div>
        <span className="font-bold text-xl tracking-tight text-slate-900 hidden md:block">EmonPlay</span>
      </div>
      
      <div className="flex-1 w-full space-y-1 px-4">
        <NavItem icon={<Home size={20} />} label="Home" active={activeView === 'feed'} onClick={() => setView('feed')} />
        <NavItem icon={<ListMusic size={20} />} label="Playlists" active={activeView === 'playlists'} onClick={() => setView('playlists')} />
        <NavItem icon={<HistoryIcon size={20} />} label="History" active={activeView === 'history'} onClick={() => setView('history')} />
        <NavItem icon={<Download size={20} />} label="Downloads" active={activeView === 'offline'} onClick={() => setView('offline')} />
      </div>

      <div className="w-full px-4 mt-auto space-y-1 border-t border-slate-100 pt-4">
        <NavItem icon={<Settings size={20} />} label="Settings" active={activeView === 'settings'} onClick={() => setView('settings')} />
        {user ? (
          <NavItem icon={<LogOut size={20} />} label="Logout" active={false} onClick={onLogout} />
        ) : (
          <NavItem icon={<User size={20} />} label="Login" active={false} onClick={onLogin} />
        )}
      </div>
    </nav>
  );
};

const NavItem = ({ icon, label, active, onClick }: { icon: React.ReactNode, label: string, active: boolean, onClick: () => void }) => (
  <button 
    onClick={onClick}
    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all duration-200 ${active ? 'bg-slate-100 text-slate-900 font-semibold' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50 underline-none font-medium'}`}
  >
    <div className={`${active ? 'text-slate-900' : 'text-slate-400'}`}>{icon}</div>
    <span className="hidden md:block text-sm">{label}</span>
  </button>
);

const VideoCard = ({ video, onClick }: { video: Video, onClick: () => void }) => (
  <motion.div 
    layout
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    className="group cursor-pointer"
    onClick={onClick}
  >
    <div className="relative aspect-video rounded-2xl overflow-hidden mb-3 bg-slate-200">
      <img src={video.thumbnail} alt={video.title} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" />
      <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
        <div className="w-10 h-10 bg-white shadow-lg rounded-full flex items-center justify-center translate-y-4 group-hover:translate-y-0 transition-transform">
          <Play size={20} fill="#0f172a" className="text-slate-900 ml-1" />
        </div>
      </div>
    </div>
    <h3 className="text-slate-900 font-bold text-sm leading-snug group-hover:text-red-600 transition-colors line-clamp-2">{video.title}</h3>
    <p className="text-slate-500 text-[11px] font-medium mt-1 uppercase tracking-wider">{video.channelTitle}</p>
  </motion.div>
);

const PlayerOverlay = ({ video, onClose, onSaveOffline, isOffline }: { video: Video | null, onClose: () => void, onSaveOffline: () => void, isOffline: boolean }) => {
  if (!video) return null;

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-white/95 backdrop-blur-md z-[100] flex items-center justify-center p-4 md:p-8"
    >
      <button onClick={onClose} className="absolute top-6 right-6 text-slate-400 hover:text-slate-900 transition-colors">
        <X size={28} />
      </button>
      <div className="w-full max-w-6xl flex flex-col gap-8">
        <div className="aspect-video w-full rounded-2xl overflow-hidden bg-slate-900 shadow-2xl">
          <YouTube 
            videoId={video.id} 
            className="w-full h-full"
            opts={{
              height: '100%',
              width: '100%',
              playerVars: { autoplay: 1 }
            }}
          />
        </div>
        <div className="flex flex-col md:flex-row justify-between items-start gap-4">
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl md:text-3xl font-bold text-slate-900 mb-2 leading-tight">{video.title}</h1>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-slate-200"></div>
              <p className="text-slate-500 text-sm font-medium uppercase tracking-wide">{video.channelTitle}</p>
            </div>
          </div>
          <div className="flex gap-3 shrink-0">
            <button 
              onClick={onSaveOffline}
              disabled={isOffline}
              className={`flex items-center gap-2 px-6 py-2 rounded-full text-sm font-semibold transition-all ${isOffline ? 'bg-green-50 text-green-600 border border-green-200' : 'bg-slate-900 text-white hover:bg-slate-800 shadow-md'}`}
            >
              {isOffline ? <CheckCircle2 size={18} /> : <Download size={18} />}
              <span>{isOffline ? 'Saved Offline' : 'Save Offline'}</span>
            </button>
            <button className="p-2 bg-slate-50 border border-slate-200 text-slate-400 hover:text-red-500 rounded-full transition-colors shadow-sm">
              <Heart size={20} />
            </button>
          </div>
        </div>
        <div className="max-w-4xl">
          <p className="text-slate-500 text-sm leading-relaxed line-clamp-3">
            {video.description}
          </p>
        </div>
      </div>
    </motion.div>
  );
};

// --- Main App ---

export default function App() {
  const [view, setView] = useState<ViewState>('feed');
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [videos, setVideos] = useState<Video[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [history, setHistory] = useState<Video[]>([]);
  const [offlineVideos, setOfflineVideos] = useState<Video[]>([]);
  const [selectedVideo, setSelectedVideo] = useState<Video | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (authUser) => {
      setUser(authUser);
      if (authUser) {
        syncUserProfile(authUser);
        fetchFeed();
        fetchFirestoreData(authUser.uid);
      } else {
        setVideos([]);
        setPlaylists([]);
        setHistory([]);
      }
    });
    return () => unsubscribe();
  }, []);

  const syncUserProfile = async (authUser: FirebaseUser) => {
    const userRef = doc(db, 'users', authUser.uid);
    try {
      await setDoc(userRef, {
        uid: authUser.uid,
        email: authUser.email,
        displayName: authUser.displayName,
        photoURL: authUser.photoURL,
        lastLogin: new Date().toISOString()
      }, { merge: true });
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, `users/${authUser.uid}`);
    }
  };

  const fetchFirestoreData = async (uid: string) => {
    // Fetch History
    const historyCol = collection(db, 'users', uid, 'history');
    const historyQuery = query(historyCol, orderBy('watchedAt', 'desc'), limit(50));
    try {
      const snap = await getDocs(historyQuery);
      setHistory(snap.docs.map(d => ({ id: d.id, ...d.data() } as Video)));
    } catch (e) {
       console.error("Firestore history fetch failed (ignore if new user)");
    }

    // Fetch Offline
    const offlineCol = collection(db, 'users', uid, 'offline');
    try {
      const snap = await getDocs(offlineCol);
      setOfflineVideos(snap.docs.map(d => ({ id: d.id, ...d.data() } as Video)));
    } catch (e) {
      console.error("Firestore offline fetch failed");
    }
  };

  const fetchFeed = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/youtube/feed');
      const data = await res.json();
      if (data.items) {
        setVideos(data.items.map((item: any) => ({
          id: item.id.videoId || item.id,
          title: item.snippet.title,
          thumbnail: item.snippet.thumbnails.high.url,
          channelTitle: item.snippet.channelTitle,
          description: item.snippet.description,
          publishedAt: item.snippet.publishedAt
        })));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchPlaylists = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/youtube/playlists');
      const data = await res.json();
      if (data.items) {
        setPlaylists(data.items.map((item: any) => ({
          id: item.id,
          title: item.snippet.title,
          thumbnail: item.snippet.thumbnails.high.url,
          description: item.snippet.description,
          videoCount: item.contentDetails.itemCount
        })));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      if (view === 'feed') fetchFeed();
      if (view === 'playlists') fetchPlaylists();
      if (view === 'history' || view === 'offline') fetchFirestoreData(user.uid);
    }
  }, [view, user]);

  const handleLogin = async () => {
    const provider = new GoogleAuthProvider();
    provider.addScope('https://www.googleapis.com/auth/youtube.readonly');
    try {
        const result = await signInWithPopup(auth, provider);
        // We also need to notify the backend to store tokens in session
        const credential = GoogleAuthProvider.credentialFromResult(result);
        if (credential?.accessToken) {
            // Send to backend via a proxy or custom callback logic
            // For simplicity in this demo environment, we'll use a hidden iframe or direct fetch
            // But usually the popup callback handles this.
            // Let's just do a small fetch to "sync" session if needed, 
            // but the existing handleLogin logic used a popup to /api/auth/url.
            // Let's stick to the popup to /api/auth/url to keep backend tokens.
            const res = await fetch('/api/auth/url');
            const { url } = await res.json();
            const popup = window.open(url, 'youtube_auth', 'width=600,height=700');
            
            const handleMessage = (event: MessageEvent) => {
              if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
                fetchFeed();
                window.removeEventListener('message', handleMessage);
              }
            };
            window.addEventListener('message', handleMessage);
        }
    } catch (e) {
        console.error("Firebase Login failed", e);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
  };

  const playVideo = async (video: Video) => {
    setSelectedVideo(video);
    if (user) {
      const historyRef = doc(db, 'users', user.uid, 'history', video.id);
      try {
        await setDoc(historyRef, {
          ...video,
          watchedAt: serverTimestamp()
        });
        // Update local state
        setHistory(prev => [video, ...prev.filter(v => v.id !== video.id)].slice(0, 50));
      } catch (e) {
        handleFirestoreError(e, OperationType.WRITE, `users/${user.uid}/history/${video.id}`);
      }
    }
  };

  const saveOffline = async (video: Video) => {
    if (!user) return;
    const offlineRef = doc(db, 'users', user.uid, 'offline', video.id);
    try {
      await setDoc(offlineRef, {
        ...video,
        savedAt: serverTimestamp()
      });
      setOfflineVideos(prev => [...prev, video]);
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, `users/${user.uid}/offline/${video.id}`);
    }
  };

  const isVideoOffline = (id: string) => offlineVideos.some(v => v.id === id);

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-slate-800 flex font-sans">
      <Navbar 
        activeView={view} 
        setView={setView} 
        user={user} 
        onLogin={handleLogin} 
        onLogout={handleLogout} 
      />

      <main className="flex-1 ml-20 md:ml-64 p-8">
        <header className="mb-12 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
              {view === 'feed' ? 'Featured Feed' : 
               view.charAt(0).toUpperCase() + view.slice(1)}
            </h1>
            <p className="text-slate-500 text-sm mt-1">
              {view === 'feed' && 'Curation of the most insightful content'}
              {view === 'playlists' && 'Manage your personal video collections'}
              {view === 'history' && 'Pickup where you recently left off'}
              {view === 'offline' && 'Content available for local playback'}
            </p>
          </div>
          <div className="relative max-w-md w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input 
              type="text" 
              placeholder="Search content..." 
              className="w-full bg-white border border-slate-200 rounded-full py-2 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200 transition-all shadow-sm"
            />
          </div>
        </header>

        <AnimatePresence mode="wait">
          {!user && view !== 'offline' ? (
            <motion.div 
              key="login-prompt"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="h-[60vh] flex flex-col items-center justify-center text-center space-y-8 bg-white rounded-3xl border border-slate-200 p-12 shadow-sm"
            >
              <div className="w-16 h-16 bg-red-600 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-red-600/20">
                <Play size={28} fill="currentColor" />
              </div>
              <div className="max-w-xs">
                <h2 className="text-2xl font-bold text-slate-900 mb-2">Connect to YouTube</h2>
                <p className="text-slate-500 text-sm">Authentication is required to access your private collections and curated feed.</p>
              </div>
              <button 
                onClick={handleLogin}
                className="px-10 py-3 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-full transition-all active:scale-95 shadow-lg flex items-center gap-2"
              >
                <User size={18} />
                Continue with Google
              </button>
            </motion.div>
          ) : (
            <motion.div 
              key={view}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-8"
            >
              {view === 'feed' && videos.map((v) => (
                <div key={v.id}>
                  <VideoCard video={v} onClick={() => playVideo(v)} />
                </div>
              ))}
              
              {view === 'history' && history.map((v) => (
                <div key={v.id}>
                  <VideoCard video={v} onClick={() => playVideo(v)} />
                </div>
              ))}
              
              {view === 'offline' && offlineVideos.map((v) => (
                <div key={v.id}>
                  <VideoCard video={v} onClick={() => playVideo(v)} />
                </div>
              ))}
              
              {view === 'playlists' && playlists.map((p) => (
                <div key={p.id} className="group cursor-pointer bg-white border border-slate-200 rounded-3xl p-3 shadow-sm hover:shadow-md transition-shadow">
                  <div className="relative aspect-video rounded-2xl overflow-hidden mb-4 bg-slate-100">
                    <img src={p.thumbnail} alt={p.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                    <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-slate-900/80 backdrop-blur-sm flex flex-col items-center justify-center text-white border-l border-white/10">
                      <ListMusic size={20} />
                      <span className="text-[11px] font-bold mt-1 uppercase tracking-widest">{p.videoCount}</span>
                    </div>
                  </div>
                  <div className="px-1 pb-1">
                    <h3 className="font-bold text-sm text-slate-900 group-hover:text-blue-600 transition-colors truncate">{p.title}</h3>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Playlist</p>
                  </div>
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {loading && (
          <div className="flex justify-center py-24">
            <div className="w-10 h-10 border-[3px] border-slate-200 border-t-slate-900 rounded-full animate-spin"></div>
          </div>
        )}
      </main>

      <AnimatePresence>
        {selectedVideo && (
          <PlayerOverlay 
            video={selectedVideo} 
            onClose={() => setSelectedVideo(null)} 
            onSaveOffline={() => saveOffline(selectedVideo)}
            isOffline={isVideoOffline(selectedVideo.id)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
