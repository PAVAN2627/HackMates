import { useState, useRef, useEffect } from 'react';
import { 
  Send, 
  Paperclip, 
  Image as ImageIcon, 
  Link as LinkIcon, 
  FileText, 
  X, 
  Crown, 
  Shield, 
  Copy, 
  ExternalLink, 
  ChevronDown, 
  MessageSquare,
  Sparkles,
  Maximize2,
  Check,
  CheckCheck
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { AvatarUpload } from '@/components/AvatarUpload';
import { MessageContextMenu } from '@/components/MessageContextMenu';
import { useAuth } from '@/contexts/AuthContext';
import { TeamChatMessage, useTeamChat } from '@/hooks/useTeamChat';
import { TeamChatAttachment } from '@/types';
import { LinkRenderer } from '@/lib/linkDetector';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const AUTHOR_COLORS = [
  'text-emerald-600 dark:text-emerald-400',
  'text-blue-600 dark:text-blue-400',
  'text-purple-600 dark:text-purple-400',
  'text-amber-600 dark:text-amber-400',
  'text-pink-600 dark:text-pink-400',
  'text-indigo-600 dark:text-indigo-400',
  'text-teal-600 dark:text-teal-400',
];

function getAuthorColor(authorId: string): string {
  let hash = 0;
  for (let i = 0; i < authorId.length; i++) {
    hash = authorId.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AUTHOR_COLORS[Math.abs(hash) % AUTHOR_COLORS.length];
}

interface WhatsAppTeamChatDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hackathonId: string;
  teamId: string;
  teamName: string;
  teamLeaderId?: string;
  teamMemberIds?: string[];
  onProfileClick?: (userId: string, userName: string) => void;
}

export function WhatsAppTeamChatDrawer({
  open,
  onOpenChange,
  hackathonId,
  teamId,
  teamName,
  teamLeaderId,
  teamMemberIds = [],
  onProfileClick,
}: WhatsAppTeamChatDrawerProps) {
  const { user } = useAuth();
  const { messages, loading, sendMessage, editMessage, deleteMessage } = useTeamChat(hackathonId, teamId);

  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [attachmentMenuOpen, setAttachmentMenuOpen] = useState(false);
  const [previewImageModal, setPreviewImageModal] = useState<string | null>(null);

  // Attachment Form Dialogs
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkData, setLinkData] = useState({ url: '', title: '' });

  const [docDialogOpen, setDocDialogOpen] = useState(false);
  const [docData, setDocData] = useState({ title: '', content: '' });

  // Staged attachments for current message
  const [stagedAttachments, setStagedAttachments] = useState<TeamChatAttachment[]>([]);

  // Context Menu
  const [contextMenu, setContextMenu] = useState<{
    isOpen: boolean;
    messageId: string;
    messageContent: string;
    position: { x: number; y: number };
    isOwnMessage: boolean;
  }>({
    isOpen: false,
    messageId: '',
    messageContent: '',
    position: { x: 0, y: 0 },
    isOwnMessage: false,
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatScrollContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll to bottom smoothly
  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior });
    }
  };

  useEffect(() => {
    if (open) {
      // Scroll immediately when drawer opens
      setTimeout(() => scrollToBottom('auto'), 150);
    }
  }, [open]);

  useEffect(() => {
    if (open) {
      scrollToBottom('smooth');
    }
  }, [messages, stagedAttachments]);

  // Handle Image Upload -> compress and convert to Base64 (Stored in Firestore, NOT Storage)
  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please select a valid image file');
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      toast.error('Image size must be under 8MB');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const src = event.target?.result as string;
      if (!src) return;

      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          let { width, height } = img;
          const maxDim = 1200;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            const compressedData = canvas.toDataURL('image/jpeg', 0.8);
            setStagedAttachments(prev => [
              ...prev,
              {
                type: 'image',
                data: compressedData,
                name: file.name,
                size: Math.round(compressedData.length * 0.75),
              }
            ]);
            toast.success('Image attached!');
          } else {
            setStagedAttachments(prev => [
              ...prev,
              {
                type: 'image',
                data: src,
                name: file.name,
                size: file.size,
              }
            ]);
            toast.success('Image attached!');
          }
        } catch (err) {
          console.error('Image compression error:', err);
          setStagedAttachments(prev => [
            ...prev,
            {
              type: 'image',
              data: src,
              name: file.name,
              size: file.size,
            }
          ]);
          toast.success('Image attached!');
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAddLinkAttachment = () => {
    if (!linkData.url.trim()) return;
    let formattedUrl = linkData.url.trim();
    if (!formattedUrl.startsWith('http://') && !formattedUrl.startsWith('https://')) {
      formattedUrl = `https://${formattedUrl}`;
    }

    setStagedAttachments(prev => [
      ...prev,
      {
        type: 'link',
        url: formattedUrl,
        name: linkData.title.trim() || formattedUrl,
      }
    ]);
    setLinkData({ url: '', title: '' });
    setLinkDialogOpen(false);
    toast.success('Link attached!');
  };

  const handleAddDocAttachment = () => {
    if (!docData.content.trim()) return;
    setStagedAttachments(prev => [
      ...prev,
      {
        type: 'document',
        name: docData.title.trim() || 'Document / Note',
        data: docData.content.trim(),
      }
    ]);
    setDocData({ title: '', content: '' });
    setDocDialogOpen(false);
    toast.success('Document snippet attached!');
  };

  const removeStagedAttachment = (index: number) => {
    setStagedAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const handleSend = async () => {
    if ((!inputText.trim() && stagedAttachments.length === 0) || isSending) return;

    setIsSending(true);
    try {
      await sendMessage(inputText.trim(), stagedAttachments.length > 0 ? stagedAttachments : undefined);
      setInputText('');
      setStagedAttachments([]);
      setAttachmentMenuOpen(false);
      scrollToBottom('smooth');
    } catch (error: any) {
      console.error('Error sending message:', error);
      toast.error('Failed to send message');
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleCopyText = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success('Copied to clipboard');
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent 
          side="right" 
          className="p-0 sm:max-w-md w-full flex flex-col h-full bg-background border-l border-border shadow-2xl"
        >
          {/* ── WhatsApp-Style Header ────────────────────────────────────────── */}
          <div className="p-3.5 bg-card/90 backdrop-blur-md border-b border-border flex items-center justify-between sticky top-0 z-20 shadow-sm">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative">
                <div className="h-10 w-10 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center text-primary font-bold">
                  <MessageSquare className="h-5 w-5 text-primary" />
                </div>
                <div className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-green-500 border-2 border-background" />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="font-bold text-sm truncate max-w-[180px] sm:max-w-[220px]">
                    {teamName}
                  </h3>
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-primary/30 text-primary">
                    Team Chat
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground truncate">
                  {teamMemberIds.length} members • Active discussion
                </p>
              </div>
            </div>

            <Button 
              variant="ghost" 
              size="sm" 
              className="h-8 w-8 p-0 rounded-full text-muted-foreground hover:text-foreground"
              onClick={() => onOpenChange(false)}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          {/* ── Chat Messages Container with WhatsApp Wallpaper Aesthetic ───── */}
          <div 
            ref={chatScrollContainerRef} 
            className="flex-1 overflow-y-auto p-4 space-y-3 bg-muted/20 relative"
            style={{
              backgroundImage: `radial-gradient(circle at 25px 25px, rgba(120, 120, 120, 0.05) 2%, transparent 0%), radial-gradient(circle at 75px 75px, rgba(120, 120, 120, 0.05) 2%, transparent 0%)`,
              backgroundSize: '100px 100px',
            }}
          >
            {loading ? (
              <div className="flex flex-col items-center justify-center h-full space-y-3 text-muted-foreground animate-pulse">
                <MessageSquare className="h-8 w-8 text-primary/40 animate-bounce" />
                <p className="text-xs">Loading team messages...</p>
              </div>
            ) : messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center p-6 space-y-3">
                <div className="p-4 rounded-full bg-primary/10 border border-primary/20">
                  <MessageSquare className="h-8 w-8 text-primary" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm">Welcome to Team Chat!</h4>
                  <p className="text-xs text-muted-foreground mt-1 max-w-xs">
                    Discuss tasks, finalize tech stack, share GitHub/Figma links and design screenshots with your team.
                  </p>
                </div>
              </div>
            ) : (
              messages.map(msg => {
                const isOwn = msg.authorId === user?.uid;
                const isLeaderMsg = msg.authorId === teamLeaderId;

                return (
                  <div
                    key={msg.id}
                    className={cn(
                      'flex gap-2.5 group transition-all items-start',
                      isOwn ? 'flex-row-reverse' : 'flex-row'
                    )}
                  >
                    {/* Member Avatar */}
                    <div 
                      className="cursor-pointer flex-shrink-0 mt-0.5"
                      onClick={() => onProfileClick?.(msg.authorId, msg.authorName || (isOwn ? 'You' : 'Teammate'))}
                    >
                      <AvatarUpload
                        currentAvatar={msg.authorAvatar || (isOwn ? user?.photoURL : null) || null}
                        userName={msg.authorName || (isOwn ? user?.displayName || 'You' : 'Teammate')}
                        size="sm"
                        editable={false}
                      />
                    </div>

                    <div className={cn(
                      'max-w-[85%] sm:max-w-[78%] flex flex-col',
                      isOwn ? 'items-end' : 'items-start'
                    )}>
                      {/* Name & Time Header Above Bubble */}
                      <div className={cn(
                        'flex items-center gap-2 mb-1 px-1',
                        isOwn ? 'flex-row-reverse' : 'flex-row'
                      )}>
                        <button
                          onClick={() => onProfileClick?.(msg.authorId, msg.authorName || (isOwn ? 'You' : 'Teammate'))}
                          className={cn(
                            'text-xs font-semibold hover:underline transition-colors flex items-center gap-1',
                            isOwn ? 'text-primary' : cn('hover:text-primary', getAuthorColor(msg.authorId))
                          )}
                        >
                          <span>{isOwn ? 'You' : (msg.authorName || 'Teammate')}</span>
                          {isLeaderMsg && (
                            <span className="text-[9px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400 px-1 py-0.2 rounded border border-amber-500/30 flex items-center gap-0.5">
                              <Crown className="h-2.5 w-2.5" /> Leader
                            </span>
                          )}
                        </button>
                        <span className="text-[10px] text-muted-foreground">
                          {(() => {
                            try {
                              const d = new Date(msg.createdAt);
                              if (isNaN(d.getTime())) return 'now';
                              return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
                            } catch {
                              return 'now';
                            }
                          })()}
                        </span>
                      </div>

                      {/* Chat Bubble */}
                      <div
                        className={cn(
                          'rounded-2xl px-3.5 py-2.5 shadow-sm text-xs relative space-y-1.5 select-text',
                          isOwn 
                            ? 'bg-primary text-primary-foreground rounded-tr-xs' 
                            : 'bg-card border border-border/80 text-card-foreground rounded-tl-xs shadow-xs'
                        )}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setContextMenu({
                            isOpen: true,
                            messageId: msg.id,
                            messageContent: msg.content,
                            position: { x: e.clientX, y: e.clientY },
                            isOwnMessage: isOwn,
                          });
                        }}
                      >
                        {/* WhatsApp Group Sender Header inside bubble for teammates */}
                        {!isOwn && (
                          <div className="flex items-center justify-between gap-2 pb-1 border-b border-border/20 mb-1">
                            <button
                              onClick={() => onProfileClick?.(msg.authorId, msg.authorName)}
                              className={cn("font-bold text-[12px] hover:underline flex items-center gap-1.5 text-left", getAuthorColor(msg.authorId))}
                            >
                              <span>{msg.authorName || 'Teammate'}</span>
                              {isLeaderMsg && (
                                <span className="text-[10px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400 px-1 py-0.2 rounded border border-amber-500/30 flex items-center gap-0.5">
                                  <Crown className="h-2.5 w-2.5" /> Leader
                                </span>
                              )}
                            </button>
                          </div>
                        )}

                        {/* Message Text */}
                        {msg.content && (
                          <div className="leading-relaxed break-words whitespace-pre-wrap font-sans">
                            <LinkRenderer text={msg.content} isOwnMessage={isOwn} />
                            {msg.edited && (
                              <span className="text-[10px] opacity-70 ml-1 italic">(edited)</span>
                            )}
                          </div>
                        )}

                        {/* Attachments Section */}
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="space-y-2 pt-1">
                            {msg.attachments.map((att, idx) => {
                              if (att.type === 'image') {
                                return (
                                  <div key={idx} className="rounded-lg overflow-hidden border border-border/50 bg-black/5 max-w-xs">
                                    <img
                                      src={att.data || att.url}
                                      alt={att.name || 'Attached image'}
                                      className="w-full h-auto max-h-48 object-cover cursor-pointer hover:opacity-95 transition-opacity"
                                      onClick={() => setPreviewImageModal(att.data || att.url || '')}
                                    />
                                  </div>
                                );
                              }

                              if (att.type === 'link') {
                                return (
                                  <a
                                    key={idx}
                                    href={att.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className={cn(
                                      'flex items-center gap-2 p-2 rounded-lg border transition-all text-xs font-medium',
                                      isOwn 
                                        ? 'bg-primary-foreground/10 border-primary-foreground/20 text-primary-foreground hover:bg-primary-foreground/20' 
                                        : 'bg-muted/70 border-border hover:bg-muted text-foreground'
                                    )}
                                  >
                                    <LinkIcon className="h-3.5 w-3.5 flex-shrink-0" />
                                    <span className="truncate flex-1">{att.name || att.url}</span>
                                    <ExternalLink className="h-3 w-3 flex-shrink-0 opacity-70" />
                                  </a>
                                );
                              }

                              if (att.type === 'document') {
                                return (
                                  <div 
                                    key={idx}
                                    className={cn(
                                      'p-2.5 rounded-lg border text-xs space-y-1',
                                      isOwn 
                                        ? 'bg-primary-foreground/10 border-primary-foreground/20' 
                                        : 'bg-muted/70 border-border'
                                    )}
                                  >
                                    <div className="flex items-center justify-between font-semibold text-[11px]">
                                      <span className="flex items-center gap-1.5">
                                        <FileText className="h-3.5 w-3.5" />
                                        {att.name || 'Document Snippet'}
                                      </span>
                                      <button
                                        onClick={() => handleCopyText(att.data || '')}
                                        className="hover:opacity-80 transition-opacity"
                                        title="Copy snippet"
                                      >
                                        <Copy className="h-3 w-3" />
                                      </button>
                                    </div>
                                    <pre className="font-mono text-[10px] p-2 bg-black/10 rounded overflow-x-auto whitespace-pre-wrap max-h-32">
                                      {att.data}
                                    </pre>
                                  </div>
                                );
                              }

                              return null;
                            })}
                          </div>
                        )}

                        {/* Timestamp & Delivery Check */}
                        <div className={cn(
                          'flex items-center justify-end gap-1 text-[10px] mt-0.5',
                          isOwn ? 'text-primary-foreground/80' : 'text-muted-foreground'
                        )}>
                          <span>
                            {(() => {
                              try {
                                const d = new Date(msg.createdAt);
                                return isNaN(d.getTime()) ? 'now' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                              } catch {
                                return 'now';
                              }
                            })()}
                          </span>
                          {isOwn && <CheckCheck className="h-3 w-3 text-sky-300" />}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* ── Staged Attachments Preview ────────────────────────────────────── */}
          {stagedAttachments.length > 0 && (
            <div className="p-2.5 bg-card border-t border-border flex flex-wrap gap-2 animate-in slide-in-from-bottom-2">
              {stagedAttachments.map((att, idx) => (
                <div 
                  key={idx}
                  className="flex items-center gap-2 pl-2.5 pr-1.5 py-1 rounded-md bg-muted text-xs border border-border"
                >
                  {att.type === 'image' && <ImageIcon className="h-3.5 w-3.5 text-blue-500" />}
                  {att.type === 'link' && <LinkIcon className="h-3.5 w-3.5 text-green-500" />}
                  {att.type === 'document' && <FileText className="h-3.5 w-3.5 text-purple-500" />}
                  <span className="truncate max-w-[140px] font-medium">{att.name || att.url}</span>
                  <button 
                    onClick={() => removeStagedAttachment(idx)}
                    className="p-1 rounded hover:bg-destructive/10 hover:text-destructive transition-colors"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* ── Bottom Input Section ─────────────────────────────────────────── */}
          <div className="p-3 bg-card border-t border-border space-y-2">
            {/* Attachment Dropdown Sheet / Action Row */}
            {attachmentMenuOpen && (
              <div className="p-2 bg-muted/60 rounded-xl border border-border flex items-center justify-around gap-2 animate-in slide-in-from-bottom-3 duration-200">
                {/* Image File Input */}
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleImageFileChange}
                  accept="image/*"
                  className="hidden"
                />
                
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col h-auto py-2 px-3 gap-1 text-[11px] border-blue-500/30 hover:bg-blue-500/10 text-blue-600 dark:text-blue-400"
                >
                  <ImageIcon className="h-4 w-4" />
                  <span>Image</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setAttachmentMenuOpen(false);
                    setLinkDialogOpen(true);
                  }}
                  className="flex flex-col h-auto py-2 px-3 gap-1 text-[11px] border-green-500/30 hover:bg-green-500/10 text-green-600 dark:text-green-400"
                >
                  <LinkIcon className="h-4 w-4" />
                  <span>Link / URL</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setAttachmentMenuOpen(false);
                    setDocDialogOpen(true);
                  }}
                  className="flex flex-col h-auto py-2 px-3 gap-1 text-[11px] border-purple-500/30 hover:bg-purple-500/10 text-purple-600 dark:text-purple-400"
                >
                  <FileText className="h-4 w-4" />
                  <span>Doc / Code</span>
                </Button>
              </div>
            )}

            <div className="flex items-center gap-1.5">
              {/* Attachment + Icon */}
              <Button
                type="button"
                variant={attachmentMenuOpen ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setAttachmentMenuOpen(!attachmentMenuOpen)}
                className="h-9 w-9 p-0 rounded-full flex-shrink-0 text-muted-foreground hover:text-foreground"
                title="Attach Document, Image, or Link"
              >
                <Paperclip className="h-4 w-4" />
              </Button>

              {/* Text Input */}
              <Input
                placeholder="Message your team..."
                value={inputText}
                onChange={e => setInputText(e.target.value)}
                onKeyDown={handleKeyPress}
                disabled={isSending}
                className="flex-1 text-xs h-9 rounded-full bg-muted/40 border-border focus-visible:ring-primary"
              />

              {/* Send Button */}
              <Button
                type="button"
                onClick={handleSend}
                disabled={(!inputText.trim() && stagedAttachments.length === 0) || isSending}
                size="sm"
                className="h-9 w-9 p-0 rounded-full flex-shrink-0 bg-primary hover:bg-primary/90 shadow-sm"
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* ── Attach Link Dialog ──────────────────────────────────────────────── */}
      <Dialog open={linkDialogOpen} onOpenChange={setLinkDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <LinkIcon className="h-5 w-5 text-green-500" /> Attach Link / Resource
            </DialogTitle>
            <DialogDescription>
              Share GitHub repositories, Figma links, Loom videos, or project URLs.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div>
              <label className="text-xs font-medium block mb-1">Link Title / Label</label>
              <Input
                placeholder="e.g., GitHub Backend Repo or Figma Prototype"
                value={linkData.title}
                onChange={e => setLinkData(prev => ({ ...prev, title: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">URL *</label>
              <Input
                placeholder="https://..."
                value={linkData.url}
                onChange={e => setLinkData(prev => ({ ...prev, url: e.target.value }))}
                autoFocus
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button variant="outline" size="sm" onClick={() => setLinkDialogOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleAddLinkAttachment} disabled={!linkData.url.trim()}>
              Attach Link
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Attach Doc / Snippet Dialog ────────────────────────────────────── */}
      <Dialog open={docDialogOpen} onOpenChange={setDocDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-purple-500" /> Share Document or Code Snippet
            </DialogTitle>
            <DialogDescription>
              Store notes, API endpoints, schema, or code directly in Firestore team chat.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div>
              <label className="text-xs font-medium block mb-1">Document / Snippet Title</label>
              <Input
                placeholder="e.g., API Spec / Auth Endpoints"
                value={docData.title}
                onChange={e => setDocData(prev => ({ ...prev, title: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Content / Code Snippet *</label>
              <Textarea
                placeholder="Paste code snippet, architectural notes, or markdown..."
                rows={5}
                value={docData.content}
                onChange={e => setDocData(prev => ({ ...prev, content: e.target.value }))}
                className="font-mono text-xs"
                autoFocus
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button variant="outline" size="sm" onClick={() => setDocDialogOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleAddDocAttachment} disabled={!docData.content.trim()}>
              Attach Document
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Image Lightbox Modal ────────────────────────────────────────────── */}
      <Dialog open={!!previewImageModal} onOpenChange={() => setPreviewImageModal(null)}>
        <DialogContent className="max-w-3xl p-2 bg-black/90 border-none">
          {previewImageModal && (
            <img
              src={previewImageModal}
              alt="Preview"
              className="w-full h-auto max-h-[80vh] object-contain rounded"
            />
          )}
        </DialogContent>
      </Dialog>

      {/* ── Context Menu for Message Actions ─────────────────────────────────── */}
      <MessageContextMenu
        isOpen={contextMenu.isOpen}
        onClose={() => setContextMenu(prev => ({ ...prev, isOpen: false }))}
        onEdit={async (newContent) => {
          await editMessage(contextMenu.messageId, newContent);
        }}
        onDelete={async () => {
          await deleteMessage(contextMenu.messageId);
        }}
        messageContent={contextMenu.messageContent}
        position={contextMenu.position}
        isOwnMessage={contextMenu.isOwnMessage}
      />
    </>
  );
}
