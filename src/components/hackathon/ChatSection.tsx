import { useState, useRef, useEffect } from 'react';
import { 
  Send, 
  MessageCircle, 
  Plus, 
  Image as ImageIcon, 
  Link as LinkIcon, 
  FileText, 
  X, 
  ExternalLink, 
  Copy 
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { MessageContextMenu } from '@/components/MessageContextMenu';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { ChatMessage } from '@/hooks/useChat';
import { TeamChatAttachment } from '@/types';
import { LinkRenderer } from '@/lib/linkDetector';
import { AvatarUpload } from '@/components/AvatarUpload';
import { toast } from 'sonner';

interface ChatSectionProps {
  messages: ChatMessage[];
  onSendMessage?: (content: string, attachments?: TeamChatAttachment[]) => void | Promise<void>;
  onEditMessage?: (messageId: string, newContent: string) => void | Promise<void>;
  onDeleteMessage?: (messageId: string) => void | Promise<void>;
  onProfileClick?: (userId: string, userName: string) => void;
  loading?: boolean;
  isAdmin?: boolean;
  hackathon?: {
    id: string;
    teamMembers?: string[];
    creatorId: string;
    status?: 'open' | 'in-progress' | 'completed';
  };
}

export function ChatSection({ 
  messages, 
  onSendMessage, 
  onEditMessage, 
  onDeleteMessage, 
  onProfileClick, 
  loading, 
  isAdmin, 
  hackathon 
}: ChatSectionProps) {
  const [newMessage, setNewMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [pressedMessageId, setPressedMessageId] = useState<string | null>(null);

  // Attachment States
  const [attachmentMenuOpen, setAttachmentMenuOpen] = useState(false);
  const [stagedAttachments, setStagedAttachments] = useState<TeamChatAttachment[]>([]);
  const [previewImageModal, setPreviewImageModal] = useState<string | null>(null);

  // Attachment Dialogs
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkData, setLinkData] = useState({ url: '', title: '' });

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

  const chatScrollContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { user } = useAuth();

  // Check if user is a member of the hackathon
  const isHackathonMember = user && hackathon && (
    hackathon.teamMembers?.includes(user.uid) || 
    hackathon.creatorId === user.uid
  );

  // Check if hackathon is open (only allow chat when status is 'open')
  const isChatDisabled = hackathon?.status !== 'open';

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

  // Handle Image Upload -> compress and convert to Base64 (Stored in Firestore directly)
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
            toast.success('Image attached');
          }
        } catch (err) {
          console.error('Image compression error:', err);
          toast.error('Failed to process image');
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);

    // Reset input
    if (e.target) e.target.value = '';
    setAttachmentMenuOpen(false);
  };

  // Add Link Attachment
  const handleAddLink = () => {
    if (!linkData.url.trim()) {
      toast.error('Please enter a valid URL');
      return;
    }

    let url = linkData.url.trim();
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      url = 'https://' + url;
    }

    setStagedAttachments(prev => [
      ...prev,
      {
        type: 'link',
        url,
        name: linkData.title.trim() || url,
      }
    ]);

    setLinkData({ url: '', title: '' });
    setLinkDialogOpen(false);
    setAttachmentMenuOpen(false);
    toast.success('Link attached');
  };

  // Add Document / Code Snippet
  const handleAddDoc = () => {
    if (!docData.content.trim()) {
      toast.error('Please enter snippet or document content');
      return;
    }

    setStagedAttachments(prev => [
      ...prev,
      {
        type: 'document',
        name: docData.title.trim() || 'Snippet',
        data: docData.content.trim(),
        content: docData.content.trim(),
      }
    ]);

    setDocData({ title: '', content: '' });
    setDocDialogOpen(false);
    setAttachmentMenuOpen(false);
    toast.success('Snippet attached');
  };

  const removeStagedAttachment = (index: number) => {
    setStagedAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const handleCopyText = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success('Copied to clipboard');
  };

  const handleSend = async () => {
    if ((newMessage.trim() || stagedAttachments.length > 0) && onSendMessage) {
      setIsSending(true);
      try {
        await onSendMessage(newMessage.trim(), stagedAttachments);
        setNewMessage('');
        setStagedAttachments([]);
        setAttachmentMenuOpen(false);
      } catch (err: any) {
        toast.error(err.message || 'Failed to send message');
      } finally {
        setIsSending(false);
      }
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleMessageLongPress = (messageId: string, messageContent: string, isOwnMessage: boolean, event: React.MouseEvent) => {
    event.preventDefault();
    
    // Add haptic feedback for mobile
    if ('vibrate' in navigator) {
      navigator.vibrate(50);
    }
    
    setContextMenu({
      isOpen: true,
      messageId,
      messageContent,
      position: { x: event.clientX, y: event.clientY },
      isOwnMessage,
    });
  };

  const handleMessageEdit = async (newContent: string) => {
    if (onEditMessage) {
      try {
        await onEditMessage(contextMenu.messageId, newContent);
        toast.success('Message edited successfully');
      } catch (error: any) {
        toast.error(error.message || 'Failed to edit message');
      }
    }
  };

  const handleMessageDelete = async () => {
    if (onDeleteMessage) {
      try {
        await onDeleteMessage(contextMenu.messageId);
        toast.success('Message deleted successfully');
      } catch (error: any) {
        toast.error(error.message || 'Failed to delete message');
      }
    }
  };

  if (loading) {
    return (
      <div className="glass rounded-xl flex flex-col h-[500px] animate-pulse">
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
      <div className="glass rounded-xl flex flex-col h-[520px] relative overflow-hidden border border-border/60 shadow-sm">
        {/* Messages */}
        <div ref={chatScrollContainerRef} className="flex-1 overflow-y-auto p-4 space-y-4">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <div className="flex items-center justify-center mx-auto mb-3">
                  <img 
                    src="/hackmateslogo-removebg-preview.png" 
                    alt="Loading" 
                    className="h-10 w-10 rounded-full animate-pulse"
                  />
                </div>
                <p className="text-sm text-muted-foreground">Loading chat...</p>
              </div>
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <MessageCircle className="h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-muted-foreground font-medium">No messages yet</p>
              <p className="text-sm text-muted-foreground">Be the first to share an update or say hello!</p>
            </div>
          ) : (
            messages.map((message) => {
              const isOwn = message.authorId === user?.uid;
              return (
                <div
                  key={message.id}
                  className={cn(
                    'flex gap-3 animate-fade-in',
                    isOwn && 'flex-row-reverse'
                  )}
                >
                  <div className="flex-shrink-0">
                    <AvatarUpload 
                      currentAvatar={message.authorAvatar || null}
                      userName={message.authorName || 'Unknown'}
                      size="sm"
                      editable={false}
                    />
                  </div>
                  <div className={cn(
                    'max-w-[78%] sm:max-w-[70%]',
                    isOwn && 'text-right'
                  )}>
                    <div className={cn(
                      "flex items-center gap-2 mb-1",
                      isOwn && "justify-end"
                    )}>
                      <button
                        onClick={() => onProfileClick?.(message.authorId, message.authorName || 'Unknown')}
                        className={cn(
                          'text-xs font-semibold hover:underline transition-colors',
                          isOwn ? 'text-primary' : 'text-foreground hover:text-primary'
                        )}
                      >
                        {isOwn ? 'You' : (message.authorName || 'Unknown')}
                      </button>
                      <span className="text-[10px] text-muted-foreground">
                        {(() => {
                          try {
                            const date = new Date(message.createdAt);
                            if (isNaN(date.getTime())) return 'now';
                            return date.toLocaleTimeString('en-IN', {
                              hour: '2-digit',
                              minute: '2-digit'
                            });
                          } catch {
                            return 'now';
                          }
                        })()}
                      </span>
                    </div>

                    <div 
                      className={cn(
                        'rounded-2xl px-3.5 py-2.5 inline-block text-left cursor-pointer select-none transition-all duration-150 shadow-xs space-y-1.5',
                        isOwn 
                          ? 'bg-primary text-primary-foreground rounded-tr-xs' 
                          : 'bg-muted/90 text-foreground rounded-tl-xs border border-border/50',
                        pressedMessageId === message.id ? 'scale-95 opacity-80' : ''
                      )}
                      onContextMenu={(e) => handleMessageLongPress(message.id, message.content, isOwn, e)}
                      onTouchStart={(e) => {
                        const touch = e.touches[0];
                        const startTime = Date.now();
                        const startX = touch.clientX;
                        const startY = touch.clientY;
                        
                        const pressTimer = setTimeout(() => {
                          setPressedMessageId(message.id);
                          e.preventDefault();
                          handleMessageLongPress(message.id, message.content, isOwn, {
                            clientX: startX,
                            clientY: startY,
                            preventDefault: () => {}
                          } as any);
                          setTimeout(() => setPressedMessageId(null), 100);
                        }, 500);

                        const handleTouchEnd = (endEvent: TouchEvent) => {
                          clearTimeout(pressTimer);
                          setPressedMessageId(null);
                          const endTime = Date.now();
                          const duration = endTime - startTime;
                          if (duration < 500) return;
                          
                          endEvent.preventDefault();
                          document.removeEventListener('touchend', handleTouchEnd);
                          document.removeEventListener('touchcancel', handleTouchCancel);
                        };

                        const handleTouchMove = (moveEvent: TouchEvent) => {
                          const touch = moveEvent.touches[0];
                          const deltaX = Math.abs(touch.clientX - startX);
                          const deltaY = Math.abs(touch.clientY - startY);
                          
                          if (deltaX > 10 || deltaY > 10) {
                            clearTimeout(pressTimer);
                            setPressedMessageId(null);
                            document.removeEventListener('touchend', handleTouchEnd);
                            document.removeEventListener('touchcancel', handleTouchCancel);
                            document.removeEventListener('touchmove', handleTouchMove);
                          }
                        };

                        const handleTouchCancel = () => {
                          clearTimeout(pressTimer);
                          setPressedMessageId(null);
                          document.removeEventListener('touchend', handleTouchEnd);
                          document.removeEventListener('touchcancel', handleTouchCancel);
                          document.removeEventListener('touchmove', handleTouchMove);
                        };

                        document.addEventListener('touchend', handleTouchEnd, { passive: false });
                        document.addEventListener('touchcancel', handleTouchCancel);
                        document.addEventListener('touchmove', handleTouchMove, { passive: false });
                      }}
                    >
                      {/* Text Content */}
                      {message.content && (
                        <div className="text-xs sm:text-sm leading-relaxed break-words whitespace-pre-wrap">
                          <LinkRenderer 
                            text={message.content} 
                            isOwnMessage={isOwn}
                          />
                          {message.edited && (
                            <span className="text-[10px] opacity-70 ml-2 italic">(edited)</span>
                          )}
                        </div>
                      )}

                      {/* Attachments Rendering */}
                      {message.attachments && message.attachments.length > 0 && (
                        <div className="space-y-2 pt-1">
                          {message.attachments.map((att, idx) => {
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
                                      onClick={() => handleCopyText(att.data || att.content || '')}
                                      className="hover:opacity-80 transition-opacity"
                                      title="Copy snippet"
                                    >
                                      <Copy className="h-3 w-3" />
                                    </button>
                                  </div>
                                  <pre className="text-[10px] font-mono bg-black/15 p-2 rounded max-h-32 overflow-x-auto whitespace-pre-wrap break-all select-text">
                                    {att.data || att.content}
                                  </pre>
                                </div>
                              );
                            }

                            return null;
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Staged Attachments Preview Bar */}
        {stagedAttachments.length > 0 && (
          <div className="px-4 py-2 bg-muted/60 border-t border-border flex items-center gap-2 overflow-x-auto animate-fade-in">
            {stagedAttachments.map((att, idx) => (
              <div 
                key={idx} 
                className="relative flex items-center gap-1.5 bg-background border border-border px-2.5 py-1.5 rounded-lg text-xs flex-shrink-0 shadow-xs"
              >
                {att.type === 'image' && (
                  <>
                    <img src={att.data || att.url} alt="thumbnail" className="h-6 w-6 rounded object-cover" />
                    <span className="max-w-[80px] truncate">{att.name || 'Image'}</span>
                  </>
                )}
                {att.type === 'link' && (
                  <>
                    <LinkIcon className="h-3.5 w-3.5 text-primary" />
                    <span className="max-w-[100px] truncate">{att.name || att.url}</span>
                  </>
                )}
                {att.type === 'document' && (
                  <>
                    <FileText className="h-3.5 w-3.5 text-blue-500" />
                    <span className="max-w-[100px] truncate">{att.name || 'Snippet'}</span>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => removeStagedAttachment(idx)}
                  className="ml-1 text-muted-foreground hover:text-destructive p-0.5"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Input Bar & Attachment Action Menu */}
        <div className="p-3 bg-card/60 backdrop-blur-md border-t border-border">
          {user ? (
            isHackathonMember ? (
              isChatDisabled ? (
                <div className="text-center space-y-1 py-1">
                  <p className="text-sm text-muted-foreground">
                    General chat is closed.
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {hackathon?.status === 'in-progress' && 'Hackathon is in progress. Only announcements from the creator are allowed.'}
                    {hackathon?.status === 'completed' && 'Hackathon has been completed.'}
                  </p>
                </div>
              ) : (
                <div className="relative">
                  {/* Hidden File Input */}
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleImageFileChange}
                    accept="image/*"
                    className="hidden"
                  />

                  {/* Attachment Popover Menu */}
                  {attachmentMenuOpen && (
                    <div className="absolute bottom-full left-0 mb-2 bg-card border border-border rounded-xl shadow-xl p-2 flex items-center gap-1.5 z-30 animate-in fade-in slide-in-from-bottom-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex items-center gap-1.5 text-xs h-8 px-2.5 hover:bg-primary/10 hover:text-primary rounded-lg"
                      >
                        <ImageIcon className="h-3.5 w-3.5 text-emerald-500" />
                        <span>Image</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setAttachmentMenuOpen(false);
                          setLinkDialogOpen(true);
                        }}
                        className="flex items-center gap-1.5 text-xs h-8 px-2.5 hover:bg-primary/10 hover:text-primary rounded-lg"
                      >
                        <LinkIcon className="h-3.5 w-3.5 text-blue-500" />
                        <span>Link</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setAttachmentMenuOpen(false);
                          setDocDialogOpen(true);
                        }}
                        className="flex items-center gap-1.5 text-xs h-8 px-2.5 hover:bg-primary/10 hover:text-primary rounded-lg"
                      >
                        <FileText className="h-3.5 w-3.5 text-amber-500" />
                        <span>Code / Doc</span>
                      </Button>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    {/* Attachment Toggle Button */}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setAttachmentMenuOpen(prev => !prev)}
                      className={cn(
                        "h-9 w-9 rounded-full shrink-0 transition-colors",
                        attachmentMenuOpen ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground"
                      )}
                      title="Add attachment"
                      disabled={isSending}
                    >
                      <Plus className={cn("h-4 w-4 transition-transform duration-200", attachmentMenuOpen && "rotate-45")} />
                    </Button>

                    <Input
                      placeholder="Type your message..."
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      onKeyPress={handleKeyPress}
                      className="flex-1 bg-background/80 text-sm h-9"
                      disabled={isSending}
                    />

                    <Button 
                      onClick={handleSend} 
                      disabled={(!newMessage.trim() && stagedAttachments.length === 0) || isSending}
                      size="icon"
                      className="h-9 w-9 shrink-0 rounded-full"
                    >
                      <Send className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )
            ) : (
              <div className="text-center space-y-1 py-1">
                <p className="text-sm text-muted-foreground">
                  {isAdmin ? 'Admin viewing mode - Read-only access to chat.' : 'Only hackathon members can send messages in this chat.'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {!isAdmin && 'Join the hackathon to participate in the discussion.'}
                </p>
              </div>
            )
          ) : (
            <p className="text-center text-sm text-muted-foreground py-1">
              Please sign in to participate in the chat
            </p>
          )}
        </div>
      </div>

      {/* Message Context Menu - Rendered via Portal */}
      <MessageContextMenu
        isOpen={contextMenu.isOpen}
        onClose={() => setContextMenu(prev => ({ ...prev, isOpen: false }))}
        onEdit={handleMessageEdit}
        onDelete={handleMessageDelete}
        messageContent={contextMenu.messageContent}
        position={contextMenu.position}
        isOwnMessage={contextMenu.isOwnMessage}
      />

      {/* Link Attachment Dialog */}
      <Dialog open={linkDialogOpen} onOpenChange={setLinkDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <LinkIcon className="h-5 w-5 text-primary" />
              Attach Link / Resource
            </DialogTitle>
            <DialogDescription>
              Share a GitHub repository, live demo, Figma file, or helpful reference URL.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Title or Description (Optional)</label>
              <Input
                placeholder="e.g., Live Demo / GitHub Repo"
                value={linkData.title}
                onChange={(e) => setLinkData(prev => ({ ...prev, title: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">URL *</label>
              <Input
                placeholder="https://github.com/..."
                value={linkData.url}
                onChange={(e) => setLinkData(prev => ({ ...prev, url: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddLink();
                  }
                }}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setLinkDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleAddLink} disabled={!linkData.url.trim()}>
              Attach Link
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Document / Code Snippet Dialog */}
      <Dialog open={docDialogOpen} onOpenChange={setDocDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" />
              Attach Document / Code Snippet
            </DialogTitle>
            <DialogDescription>
              Paste code snippets, configuration files, notes, or documentation directly into the chat.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Title / File Name (Optional)</label>
              <Input
                placeholder="e.g. index.ts or API Config"
                value={docData.title}
                onChange={(e) => setDocData(prev => ({ ...prev, title: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Snippet Content *</label>
              <Textarea
                rows={6}
                placeholder="Paste code or documentation text here..."
                value={docData.content}
                onChange={(e) => setDocData(prev => ({ ...prev, content: e.target.value }))}
                className="font-mono text-xs resize-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDocDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleAddDoc} disabled={!docData.content.trim()}>
              Attach Snippet
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Image Lightbox Modal */}
      <Dialog open={!!previewImageModal} onOpenChange={(open) => !open && setPreviewImageModal(null)}>
        <DialogContent className="max-w-3xl p-2 bg-black/90 border-black/50 text-white flex flex-col items-center">
          <div className="relative w-full flex items-center justify-center p-2">
            {previewImageModal && (
              <img
                src={previewImageModal}
                alt="Enlarged attachment"
                className="max-h-[80vh] w-auto object-contain rounded-lg shadow-2xl"
              />
            )}
          </div>
          <div className="w-full flex justify-end px-2 pb-1">
            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => setPreviewImageModal(null)}
              className="bg-white/10 text-white border-white/20 hover:bg-white/20"
            >
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
