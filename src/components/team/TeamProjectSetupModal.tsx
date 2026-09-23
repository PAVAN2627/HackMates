import { useState } from 'react';
import { 
  FolderGit2, 
  Globe, 
  Layers, 
  Lightbulb, 
  Save, 
  Sparkles, 
  Tag, 
  X, 
  CheckCircle, 
  Code, 
  ExternalLink,
  Github
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { HackathonTeam } from '@/types';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface TeamProjectSetupModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  team: HackathonTeam;
  isLeader: boolean;
  onSave: (data: {
    projectTitle?: string;
    projectDescription?: string;
    projectDomain?: string;
    techStack?: string[];
    repoUrl?: string;
    demoUrl?: string;
    projectStatus?: 'planning' | 'in-progress' | 'completed';
  }) => Promise<boolean>;
}

// Popular tech stack options
const POPULAR_TECH_STACK = [
  'React', 'Next.js', 'Vue.js', 'Angular', 'Svelte', 'Tailwind CSS', 'TypeScript', 'JavaScript',
  'Node.js', 'Express.js', 'Python', 'FastAPI', 'Django', 'Flask', 'Go', 'Rust', 'Java', 'Spring Boot',
  'Firebase', 'Supabase', 'PostgreSQL', 'MongoDB', 'Redis', 'GraphQL', 'REST API',
  'Gemini AI API', 'OpenAI API', 'PyTorch', 'TensorFlow', 'LangChain',
  'React Native', 'Flutter', 'Swift', 'Kotlin',
  'Docker', 'AWS', 'Google Cloud', 'Vercel', 'Netlify', 'Solidity', 'Web3.js'
];

// Project domains / tracks
const PROJECT_DOMAINS = [
  'AI / Machine Learning',
  'Web3 / Blockchain / DeFi',
  'FinTech & Banking',
  'HealthTech & BioTech',
  'EdTech & Learning',
  'CyberSecurity & Privacy',
  'Sustainability & CleanTech',
  'IoT & Hardware / Smart Devices',
  'AR / VR / Metaverse & Gaming',
  'Open Innovation / General',
  'Social Good & Community Impact'
];

export function TeamProjectSetupModal({
  open,
  onOpenChange,
  team,
  isLeader,
  onSave
}: TeamProjectSetupModalProps) {
  const [projectTitle, setProjectTitle] = useState(team.projectTitle || '');
  const [projectDescription, setProjectDescription] = useState(team.projectDescription || '');
  const [projectDomain, setProjectDomain] = useState(team.projectDomain || 'AI / Machine Learning');
  const [techStack, setTechStack] = useState<string[]>(team.techStack || []);
  const [techInput, setTechInput] = useState('');
  const [showTechDropdown, setShowTechDropdown] = useState(false);
  const [repoUrl, setRepoUrl] = useState(team.repoUrl || '');
  const [demoUrl, setDemoUrl] = useState(team.demoUrl || '');
  const [projectStatus, setProjectStatus] = useState<'planning' | 'in-progress' | 'completed'>(
    team.projectStatus || 'planning'
  );
  const [saving, setSaving] = useState(false);

  const addTech = (tech: string) => {
    const trimmed = tech.trim();
    if (trimmed && !techStack.includes(trimmed)) {
      setTechStack(prev => [...prev, trimmed]);
    }
    setTechInput('');
    setShowTechDropdown(false);
  };

  const removeTech = (tech: string) => {
    setTechStack(prev => prev.filter(t => t !== tech));
  };

  const filteredTech = POPULAR_TECH_STACK.filter(
    t => t.toLowerCase().includes(techInput.toLowerCase()) && !techStack.includes(t)
  );

  const handleSave = async () => {
    setSaving(true);
    try {
      const success = await onSave({
        projectTitle: projectTitle.trim(),
        projectDescription: projectDescription.trim(),
        projectDomain,
        techStack,
        repoUrl: repoUrl.trim(),
        demoUrl: demoUrl.trim(),
        projectStatus,
      });
      if (success) {
        onOpenChange(false);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lightbulb className="h-5 w-5 text-primary" />
            Project Settings & Domain Setup
          </DialogTitle>
          <DialogDescription>
            Configure your team's project title, domain track, technologies, and links after discussing in team chat.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Project Title */}
          <div>
            <Label htmlFor="projTitle" className="font-semibold">Project Name *</Label>
            <Input
              id="projTitle"
              placeholder="e.g., HackMates - AI Collab Platform"
              value={projectTitle}
              onChange={e => setProjectTitle(e.target.value)}
              className="mt-1"
            />
          </div>

          {/* Domain Track & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="projDomain" className="font-semibold">Domain / Track</Label>
              <Select value={projectDomain} onValueChange={setProjectDomain}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select domain track..." />
                </SelectTrigger>
                <SelectContent>
                  {PROJECT_DOMAINS.map(domain => (
                    <SelectItem key={domain} value={domain}>
                      {domain}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="projStatus" className="font-semibold">Project Stage</Label>
              <Select value={projectStatus} onValueChange={(val: any) => setProjectStatus(val)}>
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="planning">💡 Planning Phase</SelectItem>
                  <SelectItem value="in-progress">⚡ In Progress / Building</SelectItem>
                  <SelectItem value="completed">🏆 Ready for Submission</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Tech Stack */}
          <div>
            <Label className="font-semibold flex items-center justify-between">
              <span>Tech Stack</span>
              <span className="text-xs text-muted-foreground font-normal">Type & press Enter to add custom tags</span>
            </Label>
            
            {/* Search and Input */}
            <div className="relative mt-1">
              <Input
                placeholder="Search or type custom technology (e.g., Next.js, Firebase)..."
                value={techInput}
                onChange={e => {
                  setTechInput(e.target.value);
                  setShowTechDropdown(true);
                }}
                onFocus={() => setShowTechDropdown(true)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && techInput.trim()) {
                    e.preventDefault();
                    addTech(techInput.trim());
                  }
                }}
              />
              {showTechDropdown && techInput.trim() && filteredTech.length > 0 && (
                <div className="absolute z-50 w-full mt-1 bg-popover border border-border rounded-lg shadow-lg max-h-40 overflow-y-auto p-1">
                  {filteredTech.slice(0, 8).map(tech => (
                    <button
                      key={tech}
                      type="button"
                      onClick={() => addTech(tech)}
                      className="w-full text-left px-3 py-1.5 text-xs hover:bg-muted rounded-md transition-colors"
                    >
                      + {tech}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Selected Tech Badges */}
            <div className="flex flex-wrap gap-1.5 mt-2 min-h-[32px] p-2 bg-muted/30 rounded-md border border-border/50">
              {techStack.length === 0 ? (
                <span className="text-xs text-muted-foreground italic">No tech stack selected yet</span>
              ) : (
                techStack.map(tech => (
                  <Badge key={tech} variant="secondary" className="gap-1 text-xs py-1">
                    {tech}
                    <button
                      type="button"
                      onClick={() => removeTech(tech)}
                      className="hover:text-destructive transition-colors ml-0.5"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))
              )}
            </div>

            {/* Quick Popular Suggestions */}
            <div className="flex flex-wrap gap-1 mt-2">
              <span className="text-xs text-muted-foreground self-center mr-1">Quick Add:</span>
              {['React', 'Next.js', 'Node.js', 'Python', 'Firebase', 'Gemini AI API', 'Tailwind CSS'].map(tech => {
                if (techStack.includes(tech)) return null;
                return (
                  <button
                    key={tech}
                    type="button"
                    onClick={() => addTech(tech)}
                    className="text-[11px] px-2 py-0.5 rounded-full border border-border bg-background hover:bg-primary/10 hover:border-primary/40 transition-colors text-muted-foreground hover:text-foreground"
                  >
                    + {tech}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Project Description */}
          <div>
            <Label htmlFor="projDesc" className="font-semibold">Project Problem & Summary</Label>
            <Textarea
              id="projDesc"
              placeholder="Describe what problem your project solves, core features, and architecture..."
              rows={3}
              value={projectDescription}
              onChange={e => setProjectDescription(e.target.value)}
              className="mt-1"
            />
          </div>

          {/* Links (Repo & Demo) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="repoUrl" className="font-semibold flex items-center gap-1.5">
                <Github className="h-3.5 w-3.5" /> Repository Link
              </Label>
              <Input
                id="repoUrl"
                placeholder="https://github.com/..."
                value={repoUrl}
                onChange={e => setRepoUrl(e.target.value)}
                className="mt-1 text-xs"
              />
            </div>

            <div>
              <Label htmlFor="demoUrl" className="font-semibold flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5" /> Live Demo / Figma URL
              </Label>
              <Input
                id="demoUrl"
                placeholder="https://myproject.vercel.app"
                value={demoUrl}
                onChange={e => setDemoUrl(e.target.value)}
                className="mt-1 text-xs"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-border">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving || !projectTitle.trim()} className="gap-1.5">
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
