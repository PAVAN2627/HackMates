import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, 
  Users, 
  Trophy, 
  MessageSquare, 
  X, 
  Search, 
  UserPlus, 
  Crown, 
  Settings2, 
  Github, 
  Globe, 
  CheckCircle,
  Sparkles
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { db, COLLECTIONS } from '@/lib/firebase';
import { collection, getDocs, doc, updateDoc, getDoc } from 'firebase/firestore';
import { toast } from 'sonner';
import { Hackathon, HackathonTeam } from '@/types';
import { AvatarUpload } from '@/components/AvatarUpload';
import { useProfiles } from '@/hooks/useProfiles';
import { useTeams } from '@/hooks/useTeams';
import { sendTeamAdditionEmail, sendTeamRemovalEmail } from '@/lib/emailService';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { TeamTaskManager } from '@/components/team/TeamTaskManager';
import { TeamProjectSetupModal } from '@/components/team/TeamProjectSetupModal';
import { WhatsAppTeamChatDrawer } from '@/components/team/WhatsAppTeamChatDrawer';
import { TeamChatSection } from '@/components/hackathon/TeamChatSection';
import { useTeamChat } from '@/hooks/useTeamChat';

interface TeamDetailsData extends HackathonTeam {
  hackathonId: string;
  hackathonName: string;
}

export default function TeamDetails() {
  const { hackathonId, teamId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { getProfileById, profiles } = useProfiles();
  const { addTaskToTeam, updateTaskInTeam, deleteTaskFromTeam, updateTeamProject } = useTeams();
  
  const [team, setTeam] = useState<TeamDetailsData | null>(null);
  const [hackathon, setHackathon] = useState<Hackathon | null>(null);
  const [loading, setLoading] = useState(true);

  // Modals & Drawers
  const [projectSetupOpen, setProjectSetupOpen] = useState(false);
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [removingMember, setRemovingMember] = useState<string | null>(null);
  const [invitingMember, setInvitingMember] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null); // memberId

  // Team chat messages hook
  const { messages, sendMessage, editMessage, deleteMessage, loading: chatLoading } = useTeamChat(
    hackathonId || '', 
    teamId || ''
  );

  useEffect(() => {
    window.scrollTo(0, 0);
    loadTeamDetails();
  }, [hackathonId, teamId]);

  const loadTeamDetails = async (silent = false) => {
    if (!hackathonId || !teamId) {
      if (!silent) setLoading(false);
      return;
    }

    try {
      if (!silent) setLoading(true);
      const hackathonRef = doc(db, COLLECTIONS.HACKATHONS, hackathonId);
      const snap = await getDoc(hackathonRef);
      
      if (snap.exists()) {
        const foundHackathon = { id: snap.id, ...snap.data() } as Hackathon;
        const foundTeam = (foundHackathon.teams || []).find(t => t.id === teamId);

        if (foundTeam) {
          setTeam({
            ...foundTeam,
            hackathonId: snap.id,
            hackathonName: foundHackathon.title,
          });
          setHackathon(foundHackathon);
        } else {
          toast.error('Team not found');
          navigate('/teams');
        }
      } else {
        toast.error('Hackathon not found');
        navigate('/teams');
      }
    } catch (error) {
      console.error('Error loading team details:', error);
      if (!silent) toast.error('Failed to load team details');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!hackathonId || !teamId || !hackathon || !team) return;
    setRemovingMember(memberId);
    try {
      const hackathonRef = doc(db, COLLECTIONS.HACKATHONS, hackathonId);
      const freshSnap = await getDoc(hackathonRef);
      const freshTeams = freshSnap.exists() ? (freshSnap.data().teams || []) : hackathon.teams || [];

      const updatedTeams = freshTeams.map((t: HackathonTeam) =>
        t.id === teamId
          ? { ...t, memberIds: t.memberIds.filter((id: string) => id !== memberId) }
          : t
      );
      await updateDoc(hackathonRef, { teams: updatedTeams });

      setTeam(prev => prev ? { ...prev, memberIds: prev.memberIds.filter(id => id !== memberId) } : prev);
      toast.success('Member removed');
    } catch {
      toast.error('Failed to remove member');
    } finally {
      setRemovingMember(null);
    }
  };

  const handleInviteMember = async (candidateId: string) => {
    if (!hackathonId || !teamId || !hackathon || !team) return;
    setInvitingMember(candidateId);
    try {
      const hackathonRef = doc(db, COLLECTIONS.HACKATHONS, hackathonId);
      const freshSnap = await getDoc(hackathonRef);
      const freshTeams = freshSnap.exists() ? (freshSnap.data().teams || []) : hackathon.teams || [];

      const updatedTeams = freshTeams.map((t: HackathonTeam) =>
        t.id === teamId
          ? { ...t, memberIds: [...t.memberIds, candidateId] }
          : t
      );
      await updateDoc(hackathonRef, { teams: updatedTeams });

      setTeam(prev => prev ? { ...prev, memberIds: [...prev.memberIds, candidateId] } : prev);
      setMemberSearch('');
      toast.success('Member invited to team!');
    } catch {
      toast.error('Failed to invite member');
    } finally {
      setInvitingMember(null);
    }
  };

  const isTeamLeader = team?.leaderId === user?.uid;
  const isTeamMember = team?.memberIds?.includes(user?.uid || '');

  if (loading) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" onClick={() => navigate('/teams')} className="gap-2">
          <ArrowLeft className="h-4 w-4" />
          Back to Teams
        </Button>
        <div className="flex items-center justify-center py-12">
          <div className="animate-pulse text-primary font-medium">Loading team details...</div>
        </div>
      </div>
    );
  }

  if (!team || !hackathon) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" onClick={() => navigate('/teams')} className="gap-2">
          <ArrowLeft className="h-4 w-4" />
          Back to Teams
        </Button>
        <div className="text-center py-12">
          <h2 className="text-2xl font-bold mb-2">Team not found</h2>
          <p className="text-muted-foreground">The team you're looking for doesn't exist.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Back Button */}
      <Button variant="ghost" onClick={() => navigate(`/hackathons/${hackathonId}?tab=teams`)} className="gap-2">
        <ArrowLeft className="h-4 w-4" />
        Back to Hackathon
      </Button>

      {/* ── Main Header ───────────────────────────────────────────────────── */}
      <div className="glass rounded-xl p-6 border border-border bg-gradient-to-br from-background via-background to-primary/5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-primary uppercase tracking-wider">{hackathon.title}</p>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-3xl font-extrabold">{team.name}</h1>
              {isTeamMember && <Badge className="bg-green-500 text-white text-xs">Your Team</Badge>}
              {isTeamLeader && (
                <Badge variant="outline" className="text-xs gap-1 border-yellow-500/40 text-yellow-600 dark:text-yellow-400">
                  <Crown className="h-3.5 w-3.5 text-yellow-500" /> Team Leader
                </Badge>
              )}
              {team.projectDomain && (
                <Badge variant="outline" className="text-xs bg-primary/10 border-primary/30 text-primary">
                  {team.projectDomain}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {team.memberIds?.length || 0} members • Private workspace & task dashboard
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Open WhatsApp Team Chat Button */}
            <Button
              onClick={() => setChatDrawerOpen(true)}
              className="gap-2 bg-green-600 hover:bg-green-700 text-white shadow-sm"
            >
              <div className="h-2 w-2 rounded-full bg-white animate-pulse" />
              <MessageSquare className="h-4 w-4" />
              Open Team Chat
            </Button>

            {/* Project Setup Button */}
            {isTeamMember && (
              <Button
                variant="outline"
                onClick={() => setProjectSetupOpen(true)}
                className="gap-1.5"
              >
                <Settings2 className="h-4 w-4" />
                Project Settings
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* ── Project Overview Card ─────────────────────────────────────────── */}
      <div className="glass rounded-xl p-5 border border-border space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            {team.projectTitle || 'Project Title (Not Set)'}
          </h2>
          {isTeamLeader && (
            <Button size="sm" variant="ghost" className="h-7 text-xs gap-1" onClick={() => setProjectSetupOpen(true)}>
              <Settings2 className="h-3.5 w-3.5" /> Edit
            </Button>
          )}
        </div>

        {team.projectDescription ? (
          <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
            {team.projectDescription}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground italic">
            No project description set yet. Click Project Settings to add details.
          </p>
        )}

        {/* Tech stack & links row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border/60">
          <div className="flex flex-wrap gap-1.5 items-center">
            <span className="text-xs text-muted-foreground font-medium mr-1">Tech Stack:</span>
            {team.techStack && team.techStack.length > 0 ? (
              team.techStack.map(tech => (
                <Badge key={tech} variant="secondary" className="text-xs py-0.5 px-2">
                  {tech}
                </Badge>
              ))
            ) : (
              <span className="text-xs text-muted-foreground italic">None added</span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {team.repoUrl && (
              <a
                href={team.repoUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 text-xs text-primary hover:underline font-medium"
              >
                <Github className="h-4 w-4" /> GitHub Repo
              </a>
            )}
            {team.demoUrl && (
              <a
                href={team.demoUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 text-xs text-primary hover:underline font-medium"
              >
                <Globe className="h-4 w-4" /> Live Demo
              </a>
            )}
          </div>
        </div>
      </div>

      {/* ── Team Members Row ──────────────────────────────────────────────── */}
      <div className="glass rounded-xl p-5 border border-border">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            <h3 className="text-base font-bold">Team Members</h3>
            <Badge variant="outline" className="text-xs">{team.memberIds?.length || 0}</Badge>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 mb-4">
          {team.memberIds?.map(memberId => {
            const memberProfile = getProfileById(memberId);
            const isLeader = memberId === team.leaderId;
            const isCurrentUser = memberId === user?.uid;
            const hasCommitted = hackathon?.committedMembers?.includes(memberId) || false;

            return (
              <div
                key={memberId}
                className="flex items-center justify-between p-3 bg-muted/40 rounded-lg border border-border"
              >
                <div
                  className="flex items-center gap-2.5 flex-1 cursor-pointer hover:opacity-80 min-w-0"
                  onClick={() => { if (!isCurrentUser) navigate(`/profile/${memberId}`); }}
                >
                  <AvatarUpload
                    currentAvatar={memberProfile?.avatar || null}
                    userName={memberProfile?.name || 'Unknown'}
                    userGender={memberProfile?.gender as any}
                    size="sm"
                    editable={false}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-xs truncate flex items-center gap-1">
                      {isCurrentUser ? 'You' : memberProfile?.name || 'Teammate'}
                      {isLeader && <Crown className="h-3 w-3 text-yellow-500 flex-shrink-0" />}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {memberProfile?.college || 'Teammate'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 flex-shrink-0 ml-1">
                  {isTeamLeader && !isLeader && (
                    <button
                      className="p-1 rounded text-muted-foreground hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950 transition-colors"
                      title="Remove member"
                      disabled={removingMember === memberId}
                      onClick={() => setConfirmRemove(memberId)}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Invite search for team leader */}
        {isTeamLeader && hackathon.status === 'open' && (
          <div className="border rounded-lg p-3 bg-muted/30 space-y-2">
            <p className="text-xs font-medium flex items-center gap-1.5">
              <UserPlus className="h-3.5 w-3.5" /> Invite Teammates
            </p>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Search candidates by name or skill..."
                value={memberSearch}
                onChange={e => setMemberSearch(e.target.value)}
                className="pl-8 h-8 text-xs"
              />
            </div>
            {memberSearch.trim() && (
              <div className="max-h-40 overflow-y-auto space-y-1">
                {profiles
                  .filter(p => p.uid !== user?.uid && !team.memberIds.includes(p.uid) && (
                    p.name.toLowerCase().includes(memberSearch.toLowerCase()) ||
                    p.skills?.some(s => s.toLowerCase().includes(memberSearch.toLowerCase()))
                  ))
                  .slice(0, 6)
                  .map(candidate => (
                    <div key={candidate.uid} className="flex items-center justify-between p-2 rounded bg-background border text-xs">
                      <div className="flex items-center gap-2">
                        <AvatarUpload currentAvatar={candidate.avatar || null} userName={candidate.name} size="sm" editable={false} />
                        <div>
                          <p className="font-medium">{candidate.name}</p>
                          <p className="text-[10px] text-muted-foreground">{candidate.skills?.slice(0, 2).join(', ')}</p>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        className="h-6 text-xs px-2.5"
                        disabled={invitingMember === candidate.uid}
                        onClick={() => handleInviteMember(candidate.uid)}
                      >
                        Invite
                      </Button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Advanced Task Management & Tracking ───────────────────────────── */}
      <TeamTaskManager
        team={team}
        isLeader={isTeamLeader}
        onAddTask={async (task) => {
          const res = await addTaskToTeam(hackathon?.id || hackathonId || '', team.id, task, hackathon?.teams || []);
          if (res) loadTeamDetails(true);
          return res;
        }}
        onUpdateTask={async (taskId, updates) => {
          const res = await updateTaskInTeam(hackathon?.id || hackathonId || '', team.id, taskId, updates, hackathon?.teams || []);
          if (res) loadTeamDetails(true);
          return res;
        }}
        onDeleteTask={async (taskId) => {
          const res = await deleteTaskFromTeam(hackathon?.id || hackathonId || '', team.id, taskId, hackathon?.teams || []);
          if (res) loadTeamDetails(true);
          return res;
        }}
        onProfileClick={(userId) => navigate(`/profile/${userId}`)}
      />

      {/* ── Embedded WhatsApp Team Chat Box ───────────────────────────────── */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-green-600" />
            <h3 className="text-lg font-bold">Team Chat</h3>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setChatDrawerOpen(true)}
            className="text-xs gap-1.5"
          >
            Open in Side Panel
          </Button>
        </div>

        <TeamChatSection
          messages={messages}
          onSendMessage={sendMessage}
          onEditMessage={editMessage}
          onDeleteMessage={deleteMessage}
          onProfileClick={(userId) => navigate(`/profile/${userId}`)}
          loading={chatLoading}
          teamLeaderId={team.leaderId}
          teamMemberIds={team.memberIds}
          teamName={team.name}
        />
      </div>

      {/* ── WhatsApp Side Drawer ─────────────────────────────────────────── */}
      <WhatsAppTeamChatDrawer
        open={chatDrawerOpen}
        onOpenChange={setChatDrawerOpen}
        hackathonId={hackathon?.id || hackathonId || ''}
        teamId={team.id}
        teamName={team.name}
        teamLeaderId={team.leaderId}
        teamMemberIds={team.memberIds}
        onProfileClick={(userId) => navigate(`/profile/${userId}`)}
      />

      {/* ── Project Setup Modal ───────────────────────────────────────────── */}
      <TeamProjectSetupModal
        open={projectSetupOpen}
        onOpenChange={setProjectSetupOpen}
        team={team}
        isLeader={isTeamLeader}
        onSave={async (projectData) => {
          const success = await updateTeamProject(
            hackathon.id,
            team.id,
            projectData,
            hackathon.teams || []
          );
          if (success) {
            loadTeamDetails();
          }
          return success;
        }}
      />

      {/* Confirm Remove Member */}
      <ConfirmDialog
        open={!!confirmRemove}
        title="Remove Member"
        description={`Remove ${getProfileById(confirmRemove || '')?.name || 'this member'} from the team?`}
        confirmLabel="Remove"
        onConfirm={() => { if (confirmRemove) handleRemoveMember(confirmRemove); setConfirmRemove(null); }}
        onCancel={() => setConfirmRemove(null)}
      />
    </div>
  );
}
