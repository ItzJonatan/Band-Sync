import React, { useState, useEffect, useCallback } from 'react';
import { 
  Music, List, Play, Plus, Trash2, Share2, 
  ChevronRight, Users, Copy, Check, X, Edit, ArrowUp, ArrowDown
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { 
  getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged 
} from 'firebase/auth';
import { 
  getFirestore, collection, doc, setDoc, getDocs, onSnapshot, 
  deleteDoc, updateDoc, serverTimestamp 
} from 'firebase/firestore';

// --- Firebase Initialization ---
const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : {
  // Fallback config for local testing if needed, though usually injected
};
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'bandsync-app';

export default function App() {
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState('library'); // 'library', 'sessions'
  const [activeSessionId, setActiveSessionId] = useState(null);
  
  // Data State
  const [songs, setSongs] = useState([]);
  const [mySessions, setMySessions] = useState([]);
  const [loading, setLoading] = useState(true);

  // --- Auth Effect ---
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (error) {
        console.error("Auth error:", error);
      }
    };
    initAuth();

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (!currentUser) setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // --- Data Fetching Effect ---
  useEffect(() => {
    if (!user) return;

    // Fetch User's Master Song Library
    const songsRef = collection(db, 'artifacts', appId, 'users', user.uid, 'songs');
    const unsubscribeSongs = onSnapshot(songsRef, (snapshot) => {
      const loadedSongs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      // Sort in memory (Rule 2: avoid complex queries)
      loadedSongs.sort((a, b) => a.title.localeCompare(b.title));
      setSongs(loadedSongs);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching songs:", error);
      setLoading(false);
    });

    // Fetch User's Created Sessions
    const sessionsRef = collection(db, 'artifacts', appId, 'users', user.uid, 'my_sessions');
    const unsubscribeSessions = onSnapshot(sessionsRef, (snapshot) => {
      const loadedSessions = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      loadedSessions.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
      setMySessions(loadedSessions);
    }, (error) => {
      console.error("Error fetching sessions:", error);
    });

    return () => {
      unsubscribeSongs();
      unsubscribeSessions();
    };
  }, [user]);

  // --- Background styling ---
  const glassPanel = "bg-white/5 backdrop-blur-[24px] border border-zinc-300/40 shadow-[0_8px_32px_0_rgba(0,0,0,0.5)] rounded-2xl";

  if (loading) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center font-sans">
        <div className="animate-pulse flex flex-col items-center">
          <Music className="w-12 h-12 mb-4 text-zinc-300" />
          <p>Loading your setlists...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-gray-100 font-sans selection:bg-zinc-500/30 flex flex-col">
      {/* Header */}
      {!activeSessionId && (
        <header className={`${glassPanel} m-4 p-4 flex justify-between items-center z-10 sticky top-4 rounded-3xl`}>
          <div className="flex items-center gap-3">
            <div className="bg-zinc-300/20 p-2 rounded-xl border border-zinc-300/30 backdrop-blur-md">
              <Music className="text-zinc-200 w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold tracking-wider bg-clip-text text-transparent bg-gradient-to-r from-zinc-100 to-zinc-500">
              SetSync
            </h1>
          </div>
        </header>
      )}

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto px-4 pb-24">
        {activeSessionId ? (
          <LiveSession 
            sessionId={activeSessionId} 
            user={user} 
            songs={songs}
            onLeave={() => setActiveSessionId(null)} 
          />
        ) : (
          <div className="space-y-6 max-w-2xl mx-auto w-full">
            {activeTab === 'library' && <SongLibrary songs={songs} user={user} />}
            {activeTab === 'sessions' && (
              <SessionManager 
                mySessions={mySessions} 
                songs={songs} 
                user={user} 
                onJoinSession={setActiveSessionId} 
              />
            )}
          </div>
        )}
      </main>

      {/* Bottom Navigation */}
      {!activeSessionId && (
        <nav className={`${glassPanel} fixed bottom-4 left-4 right-4 p-2 flex justify-around rounded-full z-20 max-w-md mx-auto`}>
          <button 
            onClick={() => setActiveTab('library')}
            className={`flex flex-col items-center p-3 rounded-full transition-all flex-1 ${activeTab === 'library' ? 'text-zinc-200 bg-white/10 shadow-[inset_0_1px_1px_rgba(255,255,255,0.2)]' : 'text-gray-400 hover:text-gray-200'}`}
          >
            <Music className="w-5 h-5 mb-1" />
            <span className="text-xs font-medium">Library</span>
          </button>
          <button 
            onClick={() => setActiveTab('sessions')}
            className={`flex flex-col items-center p-3 rounded-full transition-all flex-1 ${activeTab === 'sessions' ? 'text-zinc-200 bg-white/10 shadow-[inset_0_1px_1px_rgba(255,255,255,0.2)]' : 'text-gray-400 hover:text-gray-200'}`}
          >
            <List className="w-5 h-5 mb-1" />
            <span className="text-xs font-medium">Setlists</span>
          </button>
        </nav>
      )}
    </div>
  );
}

// ==========================================
// COMPONENT: SONG LIBRARY
// ==========================================
function SongLibrary({ songs, user }) {
  const [isAdding, setIsAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newScale, setNewScale] = useState('');
  const [newArtist, setNewArtist] = useState('');

  const handleAddSong = async (e) => {
    e.preventDefault();
    if (!newTitle || !newScale) return;

    try {
      const songRef = collection(db, 'artifacts', appId, 'users', user.uid, 'songs');
      // Use standard auto-ID for songs
      await setDoc(doc(songRef), {
        title: newTitle,
        scale: newScale,
        artist: newArtist,
        createdAt: serverTimestamp()
      });
      setIsAdding(false);
      setNewTitle('');
      setNewScale('');
      setNewArtist('');
    } catch (err) {
      console.error("Error adding song", err);
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'songs', id));
    } catch (err) {
      console.error("Error deleting", err);
    }
  };

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex justify-between items-center mb-6 mt-2">
        <h2 className="text-2xl font-bold text-white drop-shadow-md">Master Library</h2>
        <button 
          onClick={() => setIsAdding(!isAdding)}
          className="bg-white/10 hover:bg-white/20 text-zinc-200 p-2 rounded-full transition-colors border border-zinc-300/40 backdrop-blur-md shadow-lg"
        >
          {isAdding ? <X className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
        </button>
      </div>

      {isAdding && (
        <form onSubmit={handleAddSong} className="bg-white/5 backdrop-blur-[24px] border border-zinc-300/40 rounded-2xl p-5 mb-6 shadow-[0_8px_32px_0_rgba(0,0,0,0.5)]">
          <h3 className="text-lg font-semibold mb-4 text-zinc-200">Add New Song</h3>
          <div className="space-y-4">
            <input 
              type="text" placeholder="Song Title" required
              className="w-full bg-black/20 backdrop-blur-md border border-zinc-300/40 rounded-xl px-4 py-3 text-white placeholder-gray-400 focus:outline-none focus:border-zinc-300 focus:ring-1 focus:ring-zinc-300 transition-all shadow-inner"
              value={newTitle} onChange={e => setNewTitle(e.target.value)}
            />
            <div className="flex gap-4">
              <input 
                type="text" placeholder="Key / Scale (e.g., C Major, Gm)" required
                className="w-1/2 bg-black/20 backdrop-blur-md border border-zinc-300/40 rounded-xl px-4 py-3 text-white placeholder-gray-400 focus:outline-none focus:border-zinc-300 focus:ring-1 focus:ring-zinc-300 transition-all uppercase shadow-inner"
                value={newScale} onChange={e => setNewScale(e.target.value)}
              />
              <input 
                type="text" placeholder="Artist (Optional)"
                className="w-1/2 bg-black/20 backdrop-blur-md border border-zinc-300/40 rounded-xl px-4 py-3 text-white placeholder-gray-400 focus:outline-none focus:border-zinc-300 transition-all shadow-inner"
                value={newArtist} onChange={e => setNewArtist(e.target.value)}
              />
            </div>
            <button type="submit" className="w-full bg-zinc-200 hover:bg-white text-black font-bold py-3 rounded-xl transition-all shadow-[0_0_15px_rgba(255,255,255,0.3)] border border-white/50">
              Save to Library
            </button>
          </div>
        </form>
      )}

      {songs.length === 0 && !isAdding ? (
        <div className="text-center py-12 text-gray-400 bg-white/5 backdrop-blur-xl rounded-2xl border border-zinc-300/40 border-dashed shadow-lg">
          <Music className="w-12 h-12 mx-auto mb-3 opacity-30 text-zinc-300" />
          <p>Your library is empty.</p>
          <p className="text-sm mt-1">Tap the + to add your first song.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {songs.map(song => (
            <div key={song.id} className="bg-white/5 hover:bg-white/10 backdrop-blur-xl border border-zinc-300/30 rounded-2xl p-4 flex items-center justify-between group transition-all shadow-md hover:shadow-lg">
              <div className="flex-1">
                <h3 className="text-lg font-medium text-white">{song.title}</h3>
                {song.artist && <p className="text-sm text-gray-400">{song.artist}</p>}
              </div>
              <div className="flex items-center gap-4">
                <div className="bg-black/30 border border-zinc-300/30 backdrop-blur-md px-3 py-1.5 rounded-lg shadow-inner">
                  <span className="text-zinc-200 font-bold tracking-wider">{song.scale}</span>
                </div>
                <button onClick={() => handleDelete(song.id)} className="text-gray-400 hover:text-red-400 p-2 opacity-0 group-hover:opacity-100 transition-opacity md:opacity-100">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ==========================================
// COMPONENT: SESSION MANAGER (SETLISTS)
// ==========================================
function SessionManager({ mySessions, songs, user, onJoinSession }) {
  const [isCreating, setIsCreating] = useState(false);
  const [sessionName, setSessionName] = useState('');
  const [joinCode, setJoinCode] = useState('');

  const generateShortCode = () => Math.random().toString(36).substring(2, 8).toUpperCase();

  const handleCreateSession = async (e) => {
    e.preventDefault();
    if (!sessionName) return;

    const shortCode = generateShortCode();

    try {
      // 1. Create the PUBLIC session data that others can join via code
      const publicSessionRef = doc(db, 'artifacts', appId, 'public', 'data', 'sessions', shortCode);
      await setDoc(publicSessionRef, {
        name: sessionName,
        leaderId: user.uid,
        songs: [],
        currentSongId: null, // No song selected initially
        createdAt: serverTimestamp()
      });

      // 2. Save a reference in the user's private list for management
      const mySessionRef = doc(db, 'artifacts', appId, 'users', user.uid, 'my_sessions', shortCode);
      await setDoc(mySessionRef, {
        name: sessionName,
        code: shortCode,
        songCount: 0,
        createdAt: serverTimestamp()
      });

      setIsCreating(false);
      setSessionName('');
      onJoinSession(shortCode); // Automatically join as leader
    } catch (err) {
      console.error("Error creating session", err);
    }
  };

  const handleJoinExisting = (e) => {
    e.preventDefault();
    if (joinCode.trim().length === 6) {
      onJoinSession(joinCode.trim().toUpperCase());
    }
  };

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
      
      {/* Join Section */}
      <div className="bg-white/5 backdrop-blur-[24px] border border-zinc-300/40 shadow-[0_8px_32px_0_rgba(0,0,0,0.5)] rounded-2xl p-5 mb-8">
        <h3 className="text-lg font-semibold mb-3 text-zinc-200 flex items-center gap-2">
          <Users className="w-5 h-5" /> Join Live Session
        </h3>
        <form onSubmit={handleJoinExisting} className="flex gap-3">
          <input 
            type="text" placeholder="Enter 6-digit Code" required maxLength={6}
            className="flex-1 bg-black/20 backdrop-blur-md border border-zinc-300/40 rounded-xl px-4 py-3 text-white placeholder-gray-400 focus:outline-none focus:border-zinc-300 uppercase tracking-widest text-center text-lg shadow-inner"
            value={joinCode} onChange={e => setJoinCode(e.target.value)}
          />
          <button type="submit" className="bg-zinc-200 hover:bg-white text-black px-6 py-3 rounded-xl font-bold transition-all shadow-[0_0_15px_rgba(255,255,255,0.3)]">
            Join
          </button>
        </form>
      </div>

      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-white drop-shadow-md">My Setlists</h2>
        <button 
          onClick={() => setIsCreating(!isCreating)}
          className="bg-white/10 hover:bg-white/20 text-white px-4 py-2 rounded-full transition-colors border border-zinc-300/40 backdrop-blur-md text-sm font-medium flex items-center gap-2 shadow-lg"
        >
          {isCreating ? 'Cancel' : <><Plus className="w-4 h-4"/> Create Setlist</>}
        </button>
      </div>

      {isCreating && (
        <form onSubmit={handleCreateSession} className="bg-white/5 backdrop-blur-[24px] border border-zinc-300/40 shadow-[0_8px_32px_0_rgba(0,0,0,0.5)] rounded-2xl p-5 mb-6">
          <input 
            type="text" placeholder="Setlist Name (e.g., Sunday Service, Gig @ Joes)" required
            className="w-full bg-black/20 backdrop-blur-md border border-zinc-300/40 rounded-xl px-4 py-3 text-white mb-4 focus:border-zinc-300 focus:outline-none shadow-inner"
            value={sessionName} onChange={e => setSessionName(e.target.value)}
          />
          <button 
            type="submit" 
            disabled={!sessionName}
            className="w-full bg-zinc-200 hover:bg-white disabled:opacity-50 disabled:hover:bg-zinc-200 text-black font-bold py-3 rounded-xl transition-all shadow-[0_0_15px_rgba(255,255,255,0.3)] border border-white/50"
          >
            Create & Start Session
          </button>
        </form>
      )}

      <div className="grid gap-4">
        {mySessions.map(session => (
          <div key={session.id} className="bg-white/5 hover:bg-white/10 backdrop-blur-xl border border-zinc-300/30 rounded-2xl p-5 flex items-center justify-between group transition-all shadow-md hover:shadow-lg">
            <div>
              <h3 className="text-lg font-medium text-white">{session.name}</h3>
              <p className="text-sm text-gray-300">{session.songCount} songs • Code: <span className="text-zinc-200 font-mono font-bold bg-black/30 px-2 py-0.5 rounded border border-zinc-300/30">{session.code}</span></p>
            </div>
            <button 
              onClick={() => onJoinSession(session.code)}
              className="bg-white/10 text-white hover:bg-white/20 p-3 rounded-full transition-all border border-zinc-300/40 shadow-md backdrop-blur-md"
            >
              <Play className="w-5 h-5 ml-0.5" />
            </button>
          </div>
        ))}
        {mySessions.length === 0 && !isCreating && (
          <p className="text-center text-gray-400 py-8 bg-white/5 backdrop-blur-xl rounded-2xl border border-zinc-300/30">No setlists created yet.</p>
        )}
      </div>
    </div>
  );
}

// ==========================================
// COMPONENT: LIVE SESSION (REAL-TIME SYNC)
// ==========================================
function LiveSession({ sessionId, user, songs: masterSongs, onLeave }) {
  const [sessionData, setSessionData] = useState(null);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  // Edit Mode States
  const [quickTitle, setQuickTitle] = useState('');
  const [quickScale, setQuickScale] = useState('');
  const [selectedMasterId, setSelectedMasterId] = useState('');

  useEffect(() => {
    // Listen to the public session document
    const sessionRef = doc(db, 'artifacts', appId, 'public', 'data', 'sessions', sessionId);
    
    const unsubscribe = onSnapshot(sessionRef, (docSnap) => {
      if (docSnap.exists()) {
        setSessionData({ id: docSnap.id, ...docSnap.data() });
      } else {
        setError("Session not found or has ended.");
      }
    }, (err) => {
      console.error("Live session error", err);
      setError("Connection lost.");
    });

    return () => unsubscribe();
  }, [sessionId]);

  const isLeader = sessionData?.leaderId === user?.uid;

  const handleSelectSong = async (songId) => {
    if (!isLeader || isEditing) return;
    try {
      const sessionRef = doc(db, 'artifacts', appId, 'public', 'data', 'sessions', sessionId);
      // Toggle logic: deselect if the current song is clicked again
      const newActiveId = sessionData.currentSongId === songId ? null : songId;
      await updateDoc(sessionRef, {
        currentSongId: newActiveId
      });
    } catch (err) {
      console.error("Error updating current song", err);
    }
  };

  const updateSessionSongs = async (newSongs) => {
    try {
      const sessionRef = doc(db, 'artifacts', appId, 'public', 'data', 'sessions', sessionId);
      await updateDoc(sessionRef, { songs: newSongs });

      // Attempt to update private counter for the leader's list
      if (isLeader) {
        const mySessionRef = doc(db, 'artifacts', appId, 'users', user.uid, 'my_sessions', sessionId);
        await updateDoc(mySessionRef, { songCount: newSongs.length }).catch(() => {});
      }
    } catch(err) { 
      console.error(err); 
    }
  };

  const addFromLibrary = () => {
    const songToAdd = masterSongs.find(s => s.id === selectedMasterId);
    if (songToAdd) {
      updateSessionSongs([...sessionData.songs, songToAdd]);
      setSelectedMasterId('');
    }
  };

  const addCustomSong = (e) => {
    e.preventDefault();
    if(!quickTitle || !quickScale) return;
    const newSong = { id: `custom_${Date.now()}`, title: quickTitle, scale: quickScale, artist: '' };
    updateSessionSongs([...sessionData.songs, newSong]);
    setQuickTitle('');
    setQuickScale('');
  };

  const moveSong = (index, direction) => {
    const newSongs = [...sessionData.songs];
    if (direction === 'up' && index > 0) {
      [newSongs[index - 1], newSongs[index]] = [newSongs[index], newSongs[index - 1]];
    } else if (direction === 'down' && index < newSongs.length - 1) {
      [newSongs[index + 1], newSongs[index]] = [newSongs[index], newSongs[index + 1]];
    }
    updateSessionSongs(newSongs);
  };

  const removeSong = (index) => {
    const newSongs = sessionData.songs.filter((_, i) => i !== index);
    updateSessionSongs(newSongs);
  };

  const copyCode = () => {
    // Workaround for iframe clipboard
    const textArea = document.createElement("textarea");
    textArea.value = sessionId;
    document.body.appendChild(textArea);
    textArea.select();
    try {
      document.execCommand('copy');
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy', err);
    }
    document.body.removeChild(textArea);
  };

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-[80vh] text-center">
        <div className="bg-red-500/20 text-red-200 p-6 rounded-3xl border border-red-500/30 backdrop-blur-md">
          <p className="text-lg font-medium mb-4">{error}</p>
          <button onClick={onLeave} className="bg-white/10 px-6 py-2 rounded-full hover:bg-white/20 transition-colors">
            Go Back
          </button>
        </div>
      </div>
    );
  }

  if (!sessionData) {
    return (
      <div className="flex justify-center items-center h-[80vh]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-zinc-300"></div>
      </div>
    );
  }

  const currentSongDetails = sessionData.songs.find(s => s.id === sessionData.currentSongId);

  return (
    <div className="flex flex-col h-screen -mx-4 -mt-4 bg-transparent">
      
      {/* Session Header */}
      <div className="bg-white/5 backdrop-blur-[32px] border-b border-zinc-300/40 shadow-[0_4px_30px_rgba(0,0,0,0.3)] px-4 py-4 flex justify-between items-center sticky top-0 z-20">
        <button onClick={onLeave} className="text-zinc-300 hover:text-white flex items-center gap-1 transition-colors">
          <ChevronRight className="w-6 h-6 rotate-180" />
          <span className="hidden sm:inline text-sm font-medium">Leave</span>
        </button>
        
        <div className="text-center flex-1">
          <h2 className="text-lg font-bold text-white truncate px-2 drop-shadow-md">{sessionData.name}</h2>
          <div className="flex items-center justify-center gap-2 mt-1">
            <span className={`w-2 h-2 rounded-full ${isLeader ? 'bg-zinc-300' : 'bg-green-400'} animate-pulse shadow-[0_0_8px_rgba(255,255,255,0.8)]`}></span>
            <span className="text-xs text-zinc-300 uppercase tracking-widest">{isLeader ? 'Leader View' : 'Live Sync'}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isLeader && (
            <button 
              onClick={() => setIsEditing(!isEditing)} 
              className={`flex items-center justify-center p-2 rounded-full transition-colors border shadow-sm ${isEditing ? 'bg-zinc-200 text-black border-zinc-200' : 'bg-white/10 hover:bg-white/20 text-zinc-200 border-zinc-300/40'}`}
            >
              <Edit className="w-4 h-4" />
            </button>
          )}
          <button onClick={copyCode} className="bg-white/10 hover:bg-white/20 backdrop-blur-md flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium transition-colors border border-zinc-300/40 shadow-sm">
            {copied ? <Check className="w-4 h-4 text-green-400" /> : <Share2 className="w-4 h-4 text-zinc-200" />}
            <span className="font-mono tracking-widest text-white hidden sm:inline">{sessionId}</span>
          </button>
        </div>
      </div>

      {/* Edit Controls Panel (Visible only when editing) */}
      {isEditing && (
        <div className="p-4 bg-zinc-900/60 border-b border-zinc-300/30 backdrop-blur-xl shadow-lg space-y-4">
          <h3 className="text-zinc-200 font-bold flex items-center gap-2">
             Manage Setlist
          </h3>
          
          {/* Add from Library */}
          <div className="flex gap-2">
            <select 
              value={selectedMasterId}
              onChange={(e) => setSelectedMasterId(e.target.value)}
              className="flex-1 bg-black/50 border border-zinc-300/40 rounded-xl px-3 h-11 text-white focus:outline-none"
            >
              <option value="">Select from Master Library...</option>
              {masterSongs.map(s => (
                <option key={s.id} value={s.id}>{s.title} ({s.scale})</option>
              ))}
            </select>
            <button 
              onClick={addFromLibrary} 
              disabled={!selectedMasterId} 
              className="bg-zinc-200 hover:bg-white text-black px-4 rounded-xl font-bold disabled:opacity-50 transition-colors"
            >
              Add
            </button>
          </div>

          {/* Quick Add Custom */}
          <div className="pt-2 border-t border-white/10">
            <p className="text-xs text-zinc-400 mb-2 uppercase tracking-widest">Or create quick song for this session</p>
            <form onSubmit={addCustomSong} className="flex gap-2">
              <input 
                type="text" placeholder="Custom Title" value={quickTitle} onChange={e=>setQuickTitle(e.target.value)}
                className="flex-1 bg-black/50 border border-zinc-300/40 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-none"
              />
              <input 
                type="text" placeholder="Key" value={quickScale} onChange={e=>setQuickScale(e.target.value)}
                className="w-20 bg-black/50 border border-zinc-300/40 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-none uppercase"
              />
              <button 
                type="submit" 
                disabled={!quickTitle || !quickScale} 
                className="bg-zinc-200 hover:bg-white text-black px-4 rounded-xl font-bold disabled:opacity-50 transition-colors"
              >
                +
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Main Stage (Current Song Focus) - Hidden while editing to give space to the list */}
      {!isEditing && (
        <div className="flex-none p-6 flex flex-col justify-center items-center min-h-[30vh] border-b border-zinc-300/30 relative overflow-hidden bg-black/20 backdrop-blur-xl shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
          {/* Subtle background glow based on state */}
          <div className={`absolute inset-0 opacity-30 transition-colors duration-1000 ${currentSongDetails ? 'bg-zinc-400' : 'bg-black'}`}></div>
          
          <div className="z-10 text-center w-full max-w-lg">
            {currentSongDetails ? (
              <div className="animate-in zoom-in-95 duration-300">
                <p className="text-zinc-300 text-sm font-medium tracking-widest uppercase mb-2 drop-shadow-md">Currently Playing</p>
                <h1 className="text-4xl sm:text-5xl font-extrabold text-white mb-6 leading-tight drop-shadow-[0_2px_10px_rgba(255,255,255,0.3)]">
                  {currentSongDetails.title}
                </h1>
                <div className="inline-block bg-white/10 backdrop-blur-2xl border border-zinc-300/50 px-8 py-4 rounded-2xl shadow-[0_0_30px_rgba(255,255,255,0.15)]">
                  <p className="text-zinc-300 text-sm uppercase tracking-widest mb-1">Key / Scale</p>
                  <p className="text-4xl font-bold text-white drop-shadow-md">{currentSongDetails.scale}</p>
                </div>
              </div>
            ) : (
              <div className="text-zinc-400">
                <Music className="w-16 h-16 mx-auto mb-4 opacity-40 text-zinc-300" />
                <p className="text-lg font-medium drop-shadow-md">Waiting for leader to select a song...</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Setlist */}
      <div className="flex-1 overflow-y-auto p-4 custom-scrollbar bg-transparent">
        <div className="max-w-2xl mx-auto space-y-3 pb-8 mt-2">
          {sessionData.songs.length === 0 && (
             <div className="text-center py-10 border border-dashed border-zinc-300/30 rounded-2xl bg-white/5 backdrop-blur-md">
                <p className="text-zinc-400">This setlist is currently empty.</p>
                {isLeader && <p className="text-sm mt-1 text-zinc-500">Tap the Edit icon to add songs.</p>}
             </div>
          )}

          {sessionData.songs.map((song, index) => {
            const isActive = !isEditing && song.id === sessionData.currentSongId;
            return (
              <div 
                key={song.id + index}
                onClick={() => handleSelectSong(song.id)}
                className={`
                  relative overflow-hidden p-4 rounded-2xl flex items-center justify-between transition-all duration-300 backdrop-blur-xl
                  ${isActive 
                    ? 'bg-white/20 border border-zinc-200 shadow-[0_0_20px_rgba(255,255,255,0.2)] scale-[1.02]' 
                    : `bg-white/5 border border-zinc-300/30 hover:bg-white/10 hover:shadow-lg ${isLeader && !isEditing ? 'cursor-pointer' : ''}`
                  }
                `}
              >
                {/* Active indicator strip */}
                {isActive && <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-zinc-200 shadow-[0_0_10px_rgba(255,255,255,0.8)]"></div>}
                
                <div className="flex items-center gap-4 pl-2 truncate pr-2">
                  <span className={`text-sm font-mono font-bold ${isActive ? 'text-zinc-100' : 'text-zinc-400'}`}>
                    {(index + 1).toString().padStart(2, '0')}
                  </span>
                  <div className="truncate">
                    <h3 className={`text-lg font-bold truncate ${isActive ? 'text-white' : 'text-zinc-200'}`}>
                      {song.title}
                    </h3>
                  </div>
                </div>
                
                <div className="flex items-center gap-3 shrink-0">
                  <div className={`px-3 py-1.5 rounded-lg border backdrop-blur-md shadow-inner ${isActive ? 'bg-black/30 border-zinc-300/60' : 'bg-black/40 border-zinc-300/30'}`}>
                    <span className={`font-bold tracking-wide ${isActive ? 'text-white drop-shadow-md' : 'text-zinc-300'}`}>
                      {song.scale}
                    </span>
                  </div>

                  {isEditing && (
                    <div className="flex gap-1 ml-2 border-l border-zinc-300/30 pl-2">
                      <button onClick={(e) => { e.stopPropagation(); moveSong(index, 'up'); }} disabled={index === 0} className="p-1.5 text-zinc-400 hover:text-white disabled:opacity-30 transition-colors">
                        <ArrowUp className="w-5 h-5" />
                      </button>
                      <button onClick={(e) => { e.stopPropagation(); moveSong(index, 'down'); }} disabled={index === sessionData.songs.length - 1} className="p-1.5 text-zinc-400 hover:text-white disabled:opacity-30 transition-colors">
                        <ArrowDown className="w-5 h-5" />
                      </button>
                      <button onClick={(e) => { e.stopPropagation(); removeSong(index); }} className="p-1.5 text-zinc-400 hover:text-red-400 ml-1 transition-colors">
                        <Trash2 className="w-5 h-5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      
      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.2); border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.4); }
      `}} />
    </div>
  );
}