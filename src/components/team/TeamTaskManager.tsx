import { useState, useEffect } from 'react';
import { 
  CheckCircle2, 
  Circle,
  Clock, 
  Plus, 
  Trash2, 
  Edit3,
  BarChart3,
  Layers,
  Sparkles,
  Code2,
  Database,
  Cpu,
  Palette,
  Video,
  Flame,
  Calendar
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AvatarUpload } from '@/components/AvatarUpload';
import { HackathonTeam, TeamTask } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import { useProfiles } from '@/hooks/useProfiles';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface TeamTaskManagerProps {
  team: HackathonTeam;
  isLeader: boolean;
  onAddTask: (task: Omit<TeamTask, 'id' | 'createdAt'>) => Promise<boolean>;
  onUpdateTask: (taskId: string, updates: Partial<TeamTask>) => Promise<boolean>;
  onDeleteTask: (taskId: string) => Promise<boolean>;
  onProfileClick?: (userId: string, userName: string) => void;
}

// Preset task suggestions grouped by domain
const TASK_PRESETS = [
  {
    category: 'Frontend',
    icon: Code2,
    color: 'text-blue-500 bg-blue-500/10 border-blue-500/20',
    tasks: [
      { title: 'Build Responsive Landing & Hero Section', priority: 'high' as const },
      { title: 'Create Interactive User Dashboard & Navigation', priority: 'medium' as const },
      { title: 'Implement State Management & Form Validations', priority: 'medium' as const },
      { title: 'Design System & Mobile Responsive Polish', priority: 'low' as const },
    ]
  },
  {
    category: 'Backend',
    icon: Database,
    color: 'text-green-500 bg-green-500/10 border-green-500/20',
    tasks: [
      { title: 'Design Database Schema & Models', priority: 'high' as const },
      { title: 'Implement REST / GraphQL API Endpoints', priority: 'high' as const },
      { title: 'User Authentication, Sessions & Security Middleware', priority: 'high' as const },
      { title: 'CRUD Operations & Business Logic Services', priority: 'medium' as const },
    ]
  },
  {
    category: 'API & AI',
    icon: Cpu,
    color: 'text-purple-500 bg-purple-500/10 border-purple-500/20',
    tasks: [
      { title: 'Integrate Gemini / AI Prompt Pipeline', priority: 'high' as const },
      { title: 'Connect Third-party Data APIs & Webhooks', priority: 'medium' as const },
      { title: 'Setup Real-time WebSocket or Event Stream', priority: 'medium' as const },
      { title: 'API Rate Limiting & Response Caching', priority: 'low' as const },
    ]
  },
  {
    category: 'UI/UX',
    icon: Palette,
    color: 'text-pink-500 bg-pink-500/10 border-pink-500/20',
    tasks: [
      { title: 'Figma High-Fidelity UI Wireframes & Mockups', priority: 'high' as const },
      { title: 'Design Color Palette, Typography & Icons', priority: 'medium' as const },
      { title: 'User Experience Flow & Micro-interactions', priority: 'medium' as const },
    ]
  },
  {
    category: 'Pitch & Demo',
    icon: Video,
    color: 'text-amber-500 bg-amber-500/10 border-amber-500/20',
    tasks: [
      { title: 'Create 5-Slide Hackathon Pitch Deck', priority: 'high' as const },
      { title: 'Record 2-Minute Working Project Demo Video', priority: 'high' as const },
      { title: 'Write Comprehensive GitHub README & Architecture Docs', priority: 'medium' as const },
    ]
  },
];

export function TeamTaskManager({
  team,
  isLeader,
  onAddTask,
  onUpdateTask,
  onDeleteTask,
  onProfileClick
}: TeamTaskManagerProps) {
  const { user } = useAuth();
  const { getProfileById } = useProfiles();

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TeamTask | null>(null);
  const [filterStatus, setFilterStatus] = useState<'all' | 'todo' | 'in-progress' | 'completed' | 'my-tasks'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [selectedPresetGroup, setSelectedPresetGroup] = useState<string | null>(null);

  // Form State
  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    category: 'Frontend',
    assignedTo: '',
    priority: 'medium' as 'low' | 'medium' | 'high',
    dueDate: '',
  });

  const [tasksList, setTasksList] = useState<TeamTask[]>(team.tasks || []);

  useEffect(() => {
    setTasksList(team.tasks || []);
  }, [team.tasks]);

  const tasks = tasksList;
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter(t => t.status === 'completed').length;
  const inProgressTasks = tasks.filter(t => t.status === 'in-progress').length;
  const todoTasks = tasks.filter(t => t.status === 'todo').length;

  const progressPercentage = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  // Filter tasks
  const filteredTasks = tasks.filter(task => {
    // Status filter
    if (filterStatus === 'todo' && task.status !== 'todo') return false;
    if (filterStatus === 'in-progress' && task.status !== 'in-progress') return false;
    if (filterStatus === 'completed' && task.status !== 'completed') return false;
    if (filterStatus === 'my-tasks' && task.assignedTo !== user?.uid) return false;

    // Category filter
    if (categoryFilter !== 'all' && task.category !== categoryFilter) return false;

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = task.title.toLowerCase().includes(q);
      const matchDesc = task.description?.toLowerCase().includes(q);
      const matchCategory = task.category.toLowerCase().includes(q);
      const matchAssignee = task.assignedToName?.toLowerCase().includes(q);
      if (!matchTitle && !matchDesc && !matchCategory && !matchAssignee) return false;
    }

    return true;
  });

  const handleOpenCreate = (prefill?: { title?: string; category?: string; priority?: 'low' | 'medium' | 'high' }) => {
    setTaskForm({
      title: prefill?.title || '',
      description: '',
      category: prefill?.category || 'Frontend',
      assignedTo: user?.uid || '',
      priority: prefill?.priority || 'medium',
      dueDate: '',
    });
    setEditingTask(null);
    setCreateModalOpen(true);
  };

  const handleOpenEdit = (task: TeamTask) => {
    setEditingTask(task);
    setTaskForm({
      title: task.title,
      description: task.description || '',
      category: task.category,
      assignedTo: task.assignedTo || '',
      priority: (task.priority as any) || 'medium',
      dueDate: task.dueDate || '',
    });
    setCreateModalOpen(true);
  };

  const handleSaveTask = async () => {
    if (!taskForm.title.trim()) {
      toast.error('Task title is required');
      return;
    }

    const assignedProfile = taskForm.assignedTo ? getProfileById(taskForm.assignedTo) : null;
    const assignedName = assignedProfile?.name || (taskForm.assignedTo === user?.uid ? user?.displayName || 'Me' : '');
    const assignedAvatar = assignedProfile?.avatar || null;

    if (editingTask) {
      const updates = {
        title: taskForm.title.trim(),
        description: taskForm.description.trim(),
        category: taskForm.category,
        assignedTo: taskForm.assignedTo,
        assignedToName: assignedName,
        assignedToAvatar: assignedAvatar,
        priority: taskForm.priority,
        dueDate: taskForm.dueDate || undefined,
      };

      // Optimistic update
      setTasksList(prev => prev.map(t => t.id === editingTask.id ? { ...t, ...updates } : t));
      setCreateModalOpen(false);

      const success = await onUpdateTask(editingTask.id, updates);
      if (!success) {
        setTasksList(team.tasks || []);
      }
      setEditingTask(null);
    } else {
      const newTaskPayload = {
        title: taskForm.title.trim(),
        description: taskForm.description.trim(),
        category: taskForm.category,
        assignedTo: taskForm.assignedTo,
        assignedToName: assignedName,
        assignedToAvatar: assignedAvatar,
        status: 'todo' as const,
        priority: taskForm.priority,
        dueDate: taskForm.dueDate || undefined,
        createdBy: user?.uid || '',
      };

      // Optimistic create
      const tempId = `temp_${Date.now()}`;
      const tempTask: TeamTask = {
        ...newTaskPayload,
        id: tempId,
        createdAt: new Date().toISOString(),
      };
      setTasksList(prev => [...prev, tempTask]);
      setCreateModalOpen(false);

      const success = await onAddTask(newTaskPayload);
      if (!success) {
        setTasksList(team.tasks || []);
      }
    }
  };

  const handleQuickAddPreset = (preset: { title: string; priority: 'low' | 'medium' | 'high' }, category: string) => {
    // Open assignment popup modal prefilled with preset values
    handleOpenCreate({
      title: preset.title,
      category,
      priority: preset.priority,
    });
  };

  const handleStatusChange = async (taskId: string, newStatus: 'todo' | 'in-progress' | 'completed') => {
    // Optimistic status update
    setTasksList(prev => prev.map(t => {
      if (t.id === taskId) {
        return {
          ...t,
          status: newStatus,
          completedAt: newStatus === 'completed' ? new Date().toISOString() : undefined,
        };
      }
      return t;
    }));

    const success = await onUpdateTask(taskId, { status: newStatus });
    if (!success) {
      setTasksList(team.tasks || []);
    }
  };

  const handleDelete = async (taskId: string) => {
    setTasksList(prev => prev.filter(t => t.id !== taskId));
    const success = await onDeleteTask(taskId);
    if (!success) {
      setTasksList(team.tasks || []);
    }
  };

  const getPriorityBadge = (priority?: string) => {
    switch (priority) {
      case 'high':
        return <Badge variant="outline" className="bg-red-500/10 text-red-500 border-red-500/30 text-xs gap-1"><Flame className="h-3 w-3" /> High</Badge>;
      case 'medium':
        return <Badge variant="outline" className="bg-yellow-500/10 text-yellow-500 border-yellow-500/30 text-xs">Medium</Badge>;
      case 'low':
      default:
        return <Badge variant="outline" className="bg-blue-500/10 text-blue-500 border-blue-500/30 text-xs">Low</Badge>;
    }
  };

  const getCategoryBadge = (category: string) => {
    const colors: Record<string, string> = {
      Frontend: 'bg-blue-500/10 text-blue-500 border-blue-500/30',
      Backend: 'bg-green-500/10 text-green-500 border-green-500/30',
      'API & AI': 'bg-purple-500/10 text-purple-500 border-purple-500/30',
      API: 'bg-purple-500/10 text-purple-500 border-purple-500/30',
      'AI/ML': 'bg-purple-500/10 text-purple-500 border-purple-500/30',
      'UI/UX': 'bg-pink-500/10 text-pink-500 border-pink-500/30',
      Database: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30',
      'Pitch & Demo': 'bg-amber-500/10 text-amber-500 border-amber-500/30',
      Testing: 'bg-orange-500/10 text-orange-500 border-orange-500/30',
      DevOps: 'bg-cyan-500/10 text-cyan-500 border-cyan-500/30',
    };
    return (
      <Badge variant="outline" className={cn('text-xs font-medium', colors[category] || 'bg-muted text-muted-foreground')}>
        {category}
      </Badge>
    );
  };

  return (
    <div className="space-y-6">
      {/* ── Progress & Tracking Card ────────────────────────────────────── */}
      <div className="glass rounded-xl p-5 border border-border/80 shadow-sm bg-gradient-to-br from-background via-background to-primary/5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <BarChart3 className="h-5 w-5 text-primary" />
              <h3 className="font-bold text-lg">Project Progress & Tracking</h3>
              <Badge className={cn(
                'text-xs font-semibold px-2 py-0.5',
                progressPercentage === 100 
                  ? 'bg-green-500 text-white' 
                  : progressPercentage > 50 
                  ? 'bg-primary text-primary-foreground' 
                  : 'bg-yellow-500 text-white'
              )}>
                {progressPercentage}% Completed
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Real-time hackathon milestones & task distribution across teammates
            </p>
          </div>

          <Button 
            onClick={() => handleOpenCreate()} 
            size="sm" 
            className="gap-1.5 shadow-sm bg-primary hover:bg-primary/90 text-primary-foreground font-medium"
          >
            <Plus className="h-4 w-4" />
            Assign New Task
          </Button>
        </div>

        {/* Progress Bar */}
        <div className="w-full bg-muted/60 rounded-full h-3.5 mb-5 p-0.5 overflow-hidden border border-border/50">
          <div 
            className="bg-gradient-to-r from-primary via-indigo-500 to-green-500 h-full rounded-full transition-all duration-500 ease-out shadow-sm"
            style={{ width: `${progressPercentage}%` }}
          />
        </div>

        {/* Stat Counters Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          <div className="p-3 rounded-lg bg-background/80 border border-border/70 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Total Tasks</p>
              <p className="text-lg font-bold">{totalTasks}</p>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-background/80 border border-border/70 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-slate-500/10 text-slate-500">
              <Circle className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">To Do</p>
              <p className="text-lg font-bold text-slate-600 dark:text-slate-400">{todoTasks}</p>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-background/80 border border-border/70 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-blue-500/10 text-blue-500">
              <Clock className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">In Progress</p>
              <p className="text-lg font-bold text-blue-600 dark:text-blue-400">{inProgressTasks}</p>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-background/80 border border-border/70 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-green-500/10 text-green-500">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Completed</p>
              <p className="text-lg font-bold text-green-600 dark:text-green-400">{completedTasks}</p>
            </div>
          </div>
        </div>

        {/* Member Workload Breakdown */}
        <div className="pt-3 border-t border-border/60">
          <p className="text-xs font-semibold text-muted-foreground mb-2.5">Teammate Workload & Completion:</p>
          <div className="flex flex-wrap gap-2">
            {team.memberIds.map(memberId => {
              const p = getProfileById(memberId);
              const memberTasks = tasks.filter(t => t.assignedTo === memberId);
              const memberCompleted = memberTasks.filter(t => t.status === 'completed').length;
              const isCurrentUser = memberId === user?.uid;
              const isLeaderMember = memberId === team.leaderId;

              return (
                <div 
                  key={memberId} 
                  className={cn(
                    'flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs bg-background/70',
                    isCurrentUser ? 'border-primary/40 bg-primary/5' : 'border-border'
                  )}
                >
                  <AvatarUpload
                    currentAvatar={p?.avatar || null}
                    userName={p?.name || 'Teammate'}
                    userGender={p?.gender as any}
                    size="sm"
                    editable={false}
                  />
                  <div>
                    <span className="font-medium text-foreground">
                      {isCurrentUser ? 'You' : p?.name || 'Member'}
                      {isLeaderMember && ' (Leader)'}
                    </span>
                    <span className="text-muted-foreground ml-1.5 font-mono">
                      {memberCompleted}/{memberTasks.length} done
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── 1-Click Preset Suggestions ────────────────────────────────────── */}
      <div className="glass rounded-xl p-4 border border-border/80">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-500" />
            <h4 className="font-semibold text-sm">Quick Task Suggestions</h4>
            <span className="text-xs text-muted-foreground hidden sm:inline">
              (1-click to instantly add recommended roles & deliverables to your board)
            </span>
          </div>
          {selectedPresetGroup && (
            <Button 
              variant="ghost" 
              size="sm" 
              className="h-6 text-xs text-muted-foreground" 
              onClick={() => setSelectedPresetGroup(null)}
            >
              Clear
            </Button>
          )}
        </div>

        {/* Group Tabs */}
        <div className="flex flex-wrap gap-1.5 mb-3">
          {TASK_PRESETS.map(group => {
            const Icon = group.icon;
            const isSelected = selectedPresetGroup === group.category;
            return (
              <button
                key={group.category}
                onClick={() => setSelectedPresetGroup(isSelected ? null : group.category)}
                className={cn(
                  'flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors',
                  isSelected 
                    ? 'bg-primary text-primary-foreground border-primary' 
                    : `${group.color} hover:opacity-80`
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {group.category}
              </button>
            );
          })}
        </div>

        {/* Preset Task Cards */}
        {selectedPresetGroup && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 bg-muted/40 rounded-lg border border-border/60 animate-in fade-in-50 duration-200">
            {TASK_PRESETS.find(g => g.category === selectedPresetGroup)?.tasks.map((preset, idx) => {
              const alreadyAdded = tasks.some(t => t.title.toLowerCase() === preset.title.toLowerCase());
              return (
                <div 
                  key={idx} 
                  className="flex items-center justify-between p-2.5 bg-background rounded-md border border-border hover:border-primary/40 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1 pr-2">
                    <Plus className="h-3.5 w-3.5 text-primary flex-shrink-0" />
                    <p className="text-xs font-medium truncate">{preset.title}</p>
                  </div>
                  <Button
                    size="sm"
                    variant={alreadyAdded ? 'outline' : 'default'}
                    disabled={alreadyAdded}
                    className="h-6 text-xs px-2 flex-shrink-0"
                    onClick={() => handleQuickAddPreset(preset, selectedPresetGroup)}
                  >
                    {alreadyAdded ? 'Added ✓' : '+ Add'}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Filter Bar & Task List ────────────────────────────────────────── */}
      <div className="space-y-4">
        {/* Controls */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          {/* Status Tabs */}
          <div className="flex flex-wrap gap-1 bg-muted/50 p-1 rounded-lg border border-border/60">
            <button
              onClick={() => setFilterStatus('all')}
              className={cn(
                'px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
                filterStatus === 'all' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              All ({tasks.length})
            </button>
            <button
              onClick={() => setFilterStatus('todo')}
              className={cn(
                'px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
                filterStatus === 'todo' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              To Do ({todoTasks})
            </button>
            <button
              onClick={() => setFilterStatus('in-progress')}
              className={cn(
                'px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
                filterStatus === 'in-progress' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              In Progress ({inProgressTasks})
            </button>
            <button
              onClick={() => setFilterStatus('completed')}
              className={cn(
                'px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
                filterStatus === 'completed' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              Completed ({completedTasks})
            </button>
            <button
              onClick={() => setFilterStatus('my-tasks')}
              className={cn(
                'px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
                filterStatus === 'my-tasks' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              My Tasks
            </button>
          </div>

          {/* Search input */}
          <div className="flex gap-2">
            <Input
              placeholder="Search tasks..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="h-8 text-xs w-full sm:w-48"
            />
          </div>
        </div>

        {/* Task Cards Grid */}
        {filteredTasks.length === 0 ? (
          <div className="glass rounded-xl p-10 text-center border border-dashed border-border">
            <Layers className="h-10 w-10 mx-auto text-muted-foreground/40 mb-3" />
            <h4 className="font-semibold text-base mb-1">No tasks found</h4>
            <p className="text-xs text-muted-foreground mb-4">
              {searchQuery ? 'No tasks matched your search query.' : 'Get started by creating tasks or using the quick suggestions above!'}
            </p>
            <Button size="sm" onClick={() => handleOpenCreate()} className="gap-1.5">
              <Plus className="h-4 w-4" /> Create First Task
            </Button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredTasks.map(task => {
              const isAssignedToUser = task.assignedTo === user?.uid;
              const canEditOrDelete = isLeader || task.createdBy === user?.uid || isAssignedToUser;
              const assigneeProfile = task.assignedTo ? getProfileById(task.assignedTo) : null;

              return (
                <div
                  key={task.id}
                  className={cn(
                    'glass rounded-xl p-4 border transition-all hover:shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3',
                    task.status === 'completed'
                      ? 'bg-green-500/5 border-green-500/20 opacity-90'
                      : task.status === 'in-progress'
                      ? 'bg-blue-500/5 border-blue-500/20'
                      : 'bg-background/80 border-border'
                  )}
                >
                  {/* Left: Checkbox & Info */}
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <button
                      onClick={() => handleStatusChange(
                        task.id,
                        task.status === 'completed' ? 'todo' : task.status === 'todo' ? 'in-progress' : 'completed'
                      )}
                      className="mt-0.5 flex-shrink-0 text-muted-foreground hover:text-primary transition-colors"
                      title="Toggle task status"
                    >
                      {task.status === 'completed' ? (
                        <CheckCircle2 className="h-5 w-5 text-green-500 fill-green-500/20" />
                      ) : task.status === 'in-progress' ? (
                        <Clock className="h-5 w-5 text-blue-500 animate-spin-slow" />
                      ) : (
                        <Circle className="h-5 w-5 text-muted-foreground hover:text-primary" />
                      )}
                    </button>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className={cn(
                          'font-semibold text-sm truncate',
                          task.status === 'completed' && 'line-through text-muted-foreground'
                        )}>
                          {task.title}
                        </p>
                        {getCategoryBadge(task.category)}
                        {getPriorityBadge(task.priority)}
                      </div>

                      {task.description && (
                        <p className="text-xs text-muted-foreground line-clamp-2">
                          {task.description}
                        </p>
                      )}

                      {/* Meta badges: Assignee & Due Date */}
                      <div className="flex items-center gap-3 pt-1 flex-wrap text-xs text-muted-foreground">
                        {task.assignedTo ? (
                          <div 
                            className="flex items-center gap-1.5 cursor-pointer hover:text-primary"
                            onClick={() => onProfileClick?.(task.assignedTo!, task.assignedToName || 'Teammate')}
                          >
                            <AvatarUpload
                              currentAvatar={assigneeProfile?.avatar || task.assignedToAvatar || null}
                              userName={task.assignedToName || 'Assigned'}
                              size="sm"
                              editable={false}
                            />
                            <span>{isAssignedToUser ? 'Assigned to You' : task.assignedToName || 'Teammate'}</span>
                          </div>
                        ) : (
                          <span className="italic text-muted-foreground/70">Unassigned</span>
                        )}

                        {task.dueDate && (
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" /> Due: {task.dueDate}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Status Selector & Actions */}
                  <div className="flex items-center gap-2 self-end sm:self-center flex-shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-border/50 w-full sm:w-auto justify-between sm:justify-end">
                    {/* Status Dropdown */}
                    <Select
                      value={task.status}
                      onValueChange={(val: any) => handleStatusChange(task.id, val)}
                    >
                      <SelectTrigger className="h-8 text-xs w-32 bg-background">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="todo">
                          <span className="flex items-center gap-1.5 text-xs">
                            <Circle className="h-3 w-3 text-slate-400" /> To Do
                          </span>
                        </SelectItem>
                        <SelectItem value="in-progress">
                          <span className="flex items-center gap-1.5 text-xs text-blue-500">
                            <Clock className="h-3 w-3" /> In Progress
                          </span>
                        </SelectItem>
                        <SelectItem value="completed">
                          <span className="flex items-center gap-1.5 text-xs text-green-500">
                            <CheckCircle2 className="h-3 w-3" /> Completed
                          </span>
                        </SelectItem>
                      </SelectContent>
                    </Select>

                    {/* Edit & Delete */}
                    {canEditOrDelete && (
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                          onClick={() => handleOpenEdit(task)}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                          onClick={() => onDeleteTask(task.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Create / Edit Task Modal ──────────────────────────────────────── */}
      <Dialog open={createModalOpen} onOpenChange={setCreateModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-primary" />
              {editingTask ? 'Edit Task' : 'Create & Assign Task'}
            </DialogTitle>
            <DialogDescription>
              Assign technical tasks and project deliverables to team members.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Title */}
            <div>
              <Label htmlFor="taskTitle">Task Title *</Label>
              <Input
                id="taskTitle"
                placeholder="e.g., Integrate Authentication & User Profiles"
                value={taskForm.title}
                onChange={e => setTaskForm(prev => ({ ...prev, title: e.target.value }))}
                className="mt-1"
                autoFocus
              />
            </div>

            {/* Category / Role & Priority in Row */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="taskCategory">Domain / Role</Label>
                <Select
                  value={taskForm.category}
                  onValueChange={val => setTaskForm(prev => ({ ...prev, category: val }))}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Frontend">Frontend</SelectItem>
                    <SelectItem value="Backend">Backend</SelectItem>
                    <SelectItem value="API & AI">API & AI</SelectItem>
                    <SelectItem value="UI/UX">UI/UX Design</SelectItem>
                    <SelectItem value="Database">Database</SelectItem>
                    <SelectItem value="Pitch & Demo">Pitch & Demo</SelectItem>
                    <SelectItem value="Testing">Testing</SelectItem>
                    <SelectItem value="DevOps">DevOps</SelectItem>
                    <SelectItem value="General">General</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="taskPriority">Priority</Label>
                <Select
                  value={taskForm.priority}
                  onValueChange={(val: any) => setTaskForm(prev => ({ ...prev, priority: val }))}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="high">🔥 High</SelectItem>
                    <SelectItem value="medium">⚡ Medium</SelectItem>
                    <SelectItem value="low">🌱 Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Assignee */}
            <div>
              <Label htmlFor="taskAssignee">Assign To Teammate</Label>
              <Select
                value={taskForm.assignedTo}
                onValueChange={val => setTaskForm(prev => ({ ...prev, assignedTo: val }))}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select team member..." />
                </SelectTrigger>
                <SelectContent>
                  {team.memberIds.map(memberId => {
                    const profile = getProfileById(memberId);
                    const isSelf = memberId === user?.uid;
                    const isLead = memberId === team.leaderId;
                    return (
                      <SelectItem key={memberId} value={memberId}>
                        {profile?.name || (isSelf ? 'You' : 'Teammate')} {isSelf ? '(You)' : ''} {isLead ? '👑' : ''}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            {/* Due Date & Description */}
            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="taskDueDate" className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-primary" />
                  Target Due Date (Optional)
                </Label>
                {taskForm.dueDate && (
                  <button
                    type="button"
                    onClick={() => setTaskForm(prev => ({ ...prev, dueDate: '' }))}
                    className="text-xs text-muted-foreground hover:text-red-500 transition-colors"
                  >
                    Clear Date
                  </button>
                )}
              </div>
              <div className="relative mt-1">
                <Input
                  id="taskDueDate"
                  type="date"
                  value={taskForm.dueDate}
                  onChange={e => setTaskForm(prev => ({ ...prev, dueDate: e.target.value }))}
                  className="w-full"
                />
              </div>
              {/* Quick Date Shortcut Chips */}
              <div className="flex flex-wrap gap-1.5 mt-2">
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    setTaskForm(prev => ({ ...prev, dueDate: d.toISOString().split('T')[0] }));
                  }}
                  className="px-2 py-0.5 text-[11px] rounded bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground border border-border transition-colors"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    d.setDate(d.getDate() + 1);
                    setTaskForm(prev => ({ ...prev, dueDate: d.toISOString().split('T')[0] }));
                  }}
                  className="px-2 py-0.5 text-[11px] rounded bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground border border-border transition-colors"
                >
                  Tomorrow
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    d.setDate(d.getDate() + 3);
                    setTaskForm(prev => ({ ...prev, dueDate: d.toISOString().split('T')[0] }));
                  }}
                  className="px-2 py-0.5 text-[11px] rounded bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground border border-border transition-colors"
                >
                  +3 Days
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    d.setDate(d.getDate() + 7);
                    setTaskForm(prev => ({ ...prev, dueDate: d.toISOString().split('T')[0] }));
                  }}
                  className="px-2 py-0.5 text-[11px] rounded bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground border border-border transition-colors"
                >
                  +1 Week
                </button>
              </div>
            </div>

            <div>
              <Label htmlFor="taskDesc">Description & Acceptance Criteria (Optional)</Label>
              <Textarea
                id="taskDesc"
                placeholder="Add helpful details, API spec notes, or Figma links for the assignee..."
                rows={3}
                value={taskForm.description}
                onChange={e => setTaskForm(prev => ({ ...prev, description: e.target.value }))}
                className="mt-1"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button variant="outline" onClick={() => setCreateModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveTask} disabled={!taskForm.title.trim()}>
              {editingTask ? 'Save Changes' : 'Create Task'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
