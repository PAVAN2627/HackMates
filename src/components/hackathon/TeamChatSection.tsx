import { useState, useRef, useEffect } from 'react';
import { 
  Send, 
  MessageCircle, 
  Crown, 
  Shield, 
  Paperclip, 
  Image as ImageIcon, 
  Link as LinkIcon, 
  FileText, 
  X, 
  ExternalLink, 
  Copy,
  CheckCheck
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { MessageContextMenu } from '@/components/MessageContextMenu';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { TeamChatMessage } from '@/hooks/useTeamChat';
import { TeamChatAttachment } from '@/types';
import { LinkRenderer } from '@/lib/linkDetector';
import { AvatarUpload } from '@/components/AvatarUpload';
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

interface TeamChatSectionProps {
  messages: TeamChatMessage[];
  onSendMessage?: (content: string, attachments?: TeamChatAttachment[]) => void;
  onEditMessage?: (messageId: string, newContent: string) => void;
  onDeleteMessage?: (messageId: string) => void;
  onProfileClick?: (userId: string, userName: string) => void;
  loading?: boolean;
  teamLeaderId?: string;
  teamMemberIds?: string[];
  teamName?: string;
}

export function TeamChatSection({ 
  messages, 
  onSendMessage, 
  onEditMessage, 
  onDeleteMessage, 
  onProfileClick, 
  loading,
  teamLeaderId,
  teamMemberIds = [],
  teamName = 'Team'
}: TeamChatSectionProps) {
  const [newMessage, setNewMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [attachmentMenuOpen, setAttachmentMenuOpen] = useState(false);
  const [stagedAttachments, setStagedAttachments] = useState<TeamChatAttachment[]>([]);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  // Link dialog
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkData, setLinkData] = useState({ url: '', title: '' });

  // Doc dialog
  const [docDialogOpen, setDocDialogOpen] = useState(false);
  const [docData, setDocData] = useState({ title: '', content: '' });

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
  const { user } = useAuth();

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    if (chatScrollContainerRef.current) {
      chatScrollContainerRef.current.scrollTo({
        top: chatScrollContainerRef.current.scrollHeight,
        behavior
      });
    }
  };

  useEffect(() => {
    scrollToBottom('smooth');
  }, [messages, stagedAttachments]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file');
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

  const handleAddLink = () => {
    if (!linkData.url.trim()) return;
    let formatted = linkData.url.trim();
    if (!formatted.startsWith('http://') && !formatted.startsWith('https://')) {
      formatted = `https://${formatted}`;
    }
    setStagedAttachments(prev => [
      ...prev,
      {
        type: 'link',
        url: formatted,
        name: linkData.title.trim() || formatted,
      }
    ]);
    setLinkData({ url: '', title: '' });
    setLinkDialogOpen(false);
    toast.success('Link attached!');
  };

  const handleAddDoc = () => {
    if (!docData.content.trim()) return;
    setStagedAttachments(prev => [
      ...prev,
      {
        type: 'document',
        name: docData.title.trim() || 'Document Snippet',
        data: docData.content.trim(),
      }
    ]);
    setDocData({ title: '', content: '' });
    setDocDialogOpen(false);
    toast.success('Document attached!');
  };

  const handleSend = async () => {
    if ((!newMessage.trim() && stagedAttachments.length === 0) || !onSendMessage || isSending) return;

    setIsSending(true);
    try {
      await onSendMessage(
        newMessage.trim(), 
        stagedAttachments.length > 0 ? stagedAttachments : undefined
      );
      setNewMessage('');
      setStagedAttachments([]);
      setAttachmentMenuOpen(false);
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

  const getMemberRole = (userId: string) => {
    if (userId === user?.uid) return 'you';
    if (userId === teamLeaderId) return 'leader';
    return 'member';
  };

  if (loading) {
    return (
      <div className="glass rounded-xl flex flex-col h-[480px] animate-pulse">
        <div className="flex-1 p-4 space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex gap-3">
              <div className="h-8 w-8 rounded-full bg-muted" />
              <div className="flex-1">
                <div className="h-3 bg-muted rounded w-20 mb-2" />
                <div className="h-8 bg-muted rounded w-2/3" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="glass rounded-xl flex flex-col h-[520px] border border-border shadow-sm overflow-hidden bg-background">
        {/* Header */}
        <div className="p-3.5 bg-card border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="relative">
              <div className="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold">
                <MessageCircle className="h-4 w-4" />
              </div>
              <div className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-green-500 border border-background" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-semibold text-sm">{teamName} Chat</h4>
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-primary/30 text-primary">
                  {teamMemberIds.length} members
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Private chat • Real-time team collaboration
              </p>
            </div>
          </div>
        </div>

        {/* Messages */}
        <div 
          ref={chatScrollContainerRef}
          className="flex-1 overflow-y-auto p-4 space-y-3 bg-muted/15"
          style={{
            backgroundImage: `radial-gradient(circle at 25px 25px, rgba(120, 120, 120, 0.04) 2%, transparent 0%)`,
            backgroundSize: '80px 80px',
          }}
        >
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <MessageCircle className="h-10 w-10 text-muted-foreground/40 mb-3" />
              <p className="font-semibold text-sm">No messages yet</p>
              <p className="text-xs text-muted-foreground mt-1">
                Start chatting, set task assignments, and share documents with your team!
              </p>
            </div>
          ) : (
            messages.map((message) => {
              const isOwn = message.authorId === user?.uid;
              const role = getMemberRole(message.authorId);
              const isLeaderMsg = role === 'leader' || message.authorId === teamLeaderId;
              
              return (
                <div
                  key={message.id}
                  className={cn(
                    'flex gap-2.5 animate-fade-in items-start',
                    isOwn ? 'flex-row-reverse' : 'flex-row'
                  )}
                >
                  {/* Member Avatar */}
                  <div 
                    className="flex-shrink-0 cursor-pointer mt-0.5"
                    onClick={() => onProfileClick?.(message.authorId, message.authorName || (isOwn ? 'You' : 'Teammate'))}
                  >
                    <AvatarUpload 
                      currentAvatar={message.authorAvatar || (isOwn ? user?.photoURL : null) || null}
                      userName={message.authorName || (isOwn ? user?.displayName || 'You' : 'Teammate')}
                      size="sm"
                      editable={false}
                    />
                  </div>

                  <div className={cn(
                    'max-w-[80%] flex flex-col',
                    isOwn ? 'items-end' : 'items-start'
                  )}>
                    {/* Name & Time Header Above Bubble */}
                    <div className={cn(
                      'flex items-center gap-2 mb-1 px-1',
                      isOwn ? 'flex-row-reverse' : 'flex-row'
                    )}>
                      <button
                        onClick={() => onProfileClick?.(message.authorId, message.authorName || (isOwn ? 'You' : 'Teammate'))}
                        className={cn(
                          'text-xs font-semibold hover:underline transition-colors flex items-center gap-1',
                          isOwn ? 'text-primary' : cn('hover:text-primary', getAuthorColor(message.authorId))
                        )}
                      >
                        <span>{isOwn ? 'You' : (message.authorName || 'Teammate')}</span>
                        {isLeaderMsg && (
                          <span className="text-[9px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400 px-1 py-0.2 rounded border border-amber-500/30 flex items-center gap-0.5">
                            <Crown className="h-2.5 w-2.5" /> Leader
                          </span>
                        )}
                      </button>
                      <span className="text-[10px] text-muted-foreground">
                        {(() => {
                          try {
                            const d = new Date(message.createdAt);
                            if (isNaN(d.getTime())) return 'now';
                            return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
                          } catch {
                            return 'now';
                          }
                        })()}
                      </span>
                    </div>

                    <div 
                      className={cn(
                        'rounded-2xl px-3.5 py-2.5 inline-block text-left text-xs shadow-sm space-y-1.5 select-text',
                        isOwn 
                          ? 'bg-primary text-primary-foreground rounded-tr-xs' 
                          : 'bg-card border border-border text-card-foreground rounded-tl-xs shadow-xs'
                      )}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setContextMenu({
                          isOpen: true,
                          messageId: message.id,
                          messageContent: message.content,
                          position: { x: e.clientX, y: e.clientY },
                          isOwnMessage: isOwn,
                        });
                      }}
                    >
                      {/* WhatsApp Group Sender Header inside bubble for teammates */}
                      {!isOwn && (
                        <div className="flex items-center justify-between gap-2 pb-1 border-b border-border/20 mb-1">
                          <button
                            onClick={() => onProfileClick?.(message.authorId, message.authorName || 'Teammate')}
                            className={cn("font-bold text-[12px] hover:underline flex items-center gap-1.5 text-left", getAuthorColor(message.authorId))}
                          >
                            <span>{message.authorName || 'Teammate'}</span>
                            {role === 'leader' && (
                              <span className="text-[10px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400 px-1 py-0.2 rounded border border-amber-500/30 flex items-center gap-0.5">
                                <Crown className="h-2.5 w-2.5" /> Leader
                              </span>
                            )}
                          </button>
                        </div>
                      )}

                      {message.content && (
                        <div className="leading-relaxed break-words whitespace-pre-wrap">
                          <LinkRenderer 
                            text={message.content} 
                            isOwnMessage={isOwn}
                          />
                          {message.edited && (
                            <span className="text-[10px] opacity-70 ml-1 italic">(edited)</span>
                          )}
                        </div>
                      )}

                      {/* Attachments */}
                      {message.attachments && message.attachments.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          {message.attachments.map((att, idx) => {
                            if (att.type === 'image') {
                              return (
                                <img
                                  key={idx}
                                  src={att.data || att.url}
                                  alt={att.name || 'Image'}
                                  className="w-full max-h-44 object-cover rounded-lg border border-border/40 cursor-pointer hover:opacity-95 transition-opacity"
                                  onClick={() => setPreviewImage(att.data || att.url || '')}
                                />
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
                                    'flex items-center gap-2 p-2 rounded-lg border text-xs font-medium',
                                    isOwn 
                                      ? 'bg-primary-foreground/10 border-primary-foreground/20 text-primary-foreground hover:bg-primary-foreground/20' 
                                      : 'bg-muted border-border text-foreground hover:bg-muted/80'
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
                                    'p-2 rounded-lg border text-xs space-y-1',
                                    isOwn ? 'bg-primary-foreground/10 border-primary-foreground/20' : 'bg-muted border-border'
                                  )}
                                >
                                  <div className="flex items-center justify-between font-semibold text-[11px]">
                                    <span className="flex items-center gap-1">
                                      <FileText className="h-3.5 w-3.5" />
                                      {att.name || 'Snippet'}
                                    </span>
                                    <button
                                      onClick={() => {
                                        navigator.clipboard.writeText(att.data || '');
                                        toast.success('Snippet copied');
                                      }}
                                      title="Copy snippet"
                                    >
                                      <Copy className="h-3 w-3" />
                                    </button>
                                  </div>
                                  <pre className="font-mono text-[10px] p-1.5 bg-black/10 rounded overflow-x-auto whitespace-pre-wrap max-h-28">
                                    {att.data}
                                  </pre>
                                </div>
                              );
                            }

                            return null;
                          })}
                        </div>
                      )}

                      {/* Timestamp */}
                      <div className={cn(
                        'flex items-center justify-end gap-1 text-[10px] mt-0.5',
                        isOwn ? 'text-primary-foreground/80' : 'text-muted-foreground'
                      )}>
                        <span>
                          {(() => {
                            try {
                              const d = new Date(message.createdAt);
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

        {/* Staged Attachments Preview */}
        {stagedAttachments.length > 0 && (
          <div className="p-2 bg-card border-t border-border flex flex-wrap gap-2">
            {stagedAttachments.map((att, idx) => (
              <div key={idx} className="flex items-center gap-1.5 px-2 py-1 bg-muted rounded-md text-xs border">
                {att.type === 'image' && <ImageIcon className="h-3 w-3 text-blue-500" />}
                {att.type === 'link' && <LinkIcon className="h-3 w-3 text-green-500" />}
                {att.type === 'document' && <FileText className="h-3 w-3 text-purple-500" />}
                <span className="truncate max-w-[120px]">{att.name || att.url}</span>
                <button 
                  onClick={() => setStagedAttachments(prev => prev.filter((_, i) => i !== idx))}
                  className="hover:text-destructive"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Input */}
        <div className="p-3 bg-card border-t border-border space-y-2">
          {/* Attachment options sheet */}
          {attachmentMenuOpen && (
            <div className="p-2 bg-muted/60 rounded-lg border flex items-center justify-around gap-2 animate-in slide-in-from-bottom-2">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleImageUpload}
                accept="image/*"
                className="hidden"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs gap-1.5 h-7"
              >
                <ImageIcon className="h-3.5 w-3.5 text-blue-500" /> Image
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setAttachmentMenuOpen(false);
                  setLinkDialogOpen(true);
                }}
                className="text-xs gap-1.5 h-7"
              >
                <LinkIcon className="h-3.5 w-3.5 text-green-500" /> Link
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setAttachmentMenuOpen(false);
                  setDocDialogOpen(true);
                }}
                className="text-xs gap-1.5 h-7"
              >
                <FileText className="h-3.5 w-3.5 text-purple-500" /> Doc / Code
              </Button>
            </div>
          )}

          {user ? (
            <div className="flex gap-2 items-center">
              <Button
                type="button"
                variant={attachmentMenuOpen ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setAttachmentMenuOpen(!attachmentMenuOpen)}
                className="h-8 w-8 p-0 rounded-full"
                title="Attach image, link, or code"
              >
                <Paperclip className="h-4 w-4" />
              </Button>
              <Input
                placeholder="Message your team..."
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                onKeyPress={handleKeyPress}
                className="flex-1 text-xs h-8 rounded-full"
                disabled={isSending}
              />
              <Button 
                onClick={handleSend} 
                disabled={(!newMessage.trim() && stagedAttachments.length === 0) || isSending}
                size="sm"
                className="h-8 w-8 p-0 rounded-full"
              >
                <Send className="h-3.5 w-3.5" />
              </Button>
            </div>
          ) : (
            <p className="text-center text-xs text-muted-foreground">
              Please sign in to chat with your team
            </p>
          )}
        </div>
      </div>

      {/* Link Dialog */}
      <Dialog open={linkDialogOpen} onOpenChange={setLinkDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Attach Link</DialogTitle>
            <DialogDescription>Add a URL with an optional label</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <Input
              placeholder="Title / Description (optional)"
              value={linkData.title}
              onChange={e => setLinkData(prev => ({ ...prev, title: e.target.value }))}
            />
            <Input
              placeholder="https://github.com/..."
              value={linkData.url}
              onChange={e => setLinkData(prev => ({ ...prev, url: e.target.value }))}
              autoFocus
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setLinkDialogOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={handleAddLink} disabled={!linkData.url.trim()}>Attach</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Doc Dialog */}
      <Dialog open={docDialogOpen} onOpenChange={setDocDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Share Document / Code Snippet</DialogTitle>
            <DialogDescription>Stored directly in Firestore message</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <Input
              placeholder="Snippet Title"
              value={docData.title}
              onChange={e => setDocData(prev => ({ ...prev, title: e.target.value }))}
            />
            <Textarea
              placeholder="Paste code snippet or markdown..."
              rows={5}
              value={docData.content}
              onChange={e => setDocData(prev => ({ ...prev, content: e.target.value }))}
              className="font-mono text-xs"
              autoFocus
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setDocDialogOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={handleAddDoc} disabled={!docData.content.trim()}>Attach</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Lightbox */}
      <Dialog open={!!previewImage} onOpenChange={() => setPreviewImage(null)}>
        <DialogContent className="max-w-3xl p-2 bg-black/90 border-none">
          {previewImage && (
            <img src={previewImage} alt="Preview" className="w-full max-h-[80vh] object-contain rounded" />
          )}
        </DialogContent>
      </Dialog>

      {/* Context Menu */}
      <MessageContextMenu
        isOpen={contextMenu.isOpen}
        onClose={() => setContextMenu(prev => ({ ...prev, isOpen: false }))}
        onEdit={async (newContent) => {
          if (onEditMessage) await onEditMessage(contextMenu.messageId, newContent);
        }}
        onDelete={async () => {
          if (onDeleteMessage) await onDeleteMessage(contextMenu.messageId);
        }}
        messageContent={contextMenu.messageContent}
        position={contextMenu.position}
        isOwnMessage={contextMenu.isOwnMessage}
      />
    </>
  );
}
