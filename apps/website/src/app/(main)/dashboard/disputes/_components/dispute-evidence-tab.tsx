"use client";

import React, { useRef, useEffect, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useSendDisputeMessage } from "@/hooks/api/queries/use-disputes";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Plus, Send, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import type { DisputeDetail } from "@/hooks/api/queries/use-disputes";
import { apiClient } from "@/lib/api/client";
import { API_ENDPOINTS } from "@/lib/api/endpoints";

interface DisputeEvidenceTabProps {
  disputeId: string;
  disputeDetail: DisputeDetail | null | undefined;
  isLoading: boolean;
  chatState: {
    isConnected: boolean;
    typingUser: { userId: string; username: string; roles?: string[] } | null;
    sendTyping: (isTyping: boolean) => void;
  };
}

export function DisputeEvidenceTab({ disputeId, disputeDetail, isLoading, chatState }: DisputeEvidenceTabProps) {
  const { user: currentUser } = useAuth();
  const { mutate: sendMessage, isPending: isSending } = useSendDisputeMessage();
  const [messageText, setMessageText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const messages = disputeDetail?.messages || [];

  const scrollToBottom = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, chatState.typingUser]);

  // Cleanup object URLs to prevent memory leaks
  useEffect(() => {
    return () => {
      previewUrls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [previewUrls]);

  const handleSend = async () => {
    if (!messageText.trim() && pendingFiles.length === 0) return;

    if (isTypingRef.current) {
      chatState.sendTyping(false);
      isTypingRef.current = false;
    }
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);

    const formData = new FormData();
    // Always append message, even if empty, as it's required by the database
    formData.append("message", messageText.trim());
    
    pendingFiles.forEach((file) => {
      formData.append("evidence", file);
    });

    sendMessage({ 
      id: disputeId, 
      formData
    });

    setMessageText("");
    setPendingFiles([]);
    previewUrls.forEach(url => URL.revokeObjectURL(url));
    setPreviewUrls([]);
  };

  const handleFileClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const newFiles = [...pendingFiles, ...files];
    const newPreviews = files.map(file => URL.createObjectURL(file));

    setPendingFiles(newFiles);
    setPreviewUrls(prev => [...prev, ...newPreviews]);
    
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removePendingImage = (index: number) => {
    const urlToRemove = previewUrls[index];
    if (urlToRemove) URL.revokeObjectURL(urlToRemove);
    
    setPendingFiles(prev => prev.filter((_, i) => i !== index));
    setPreviewUrls(prev => prev.filter((_, i) => i !== index));
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setMessageText(e.target.value);
    
    if (!isTypingRef.current) {
      chatState.sendTyping(true);
      isTypingRef.current = true;
    }
    
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      chatState.sendTyping(false);
      isTypingRef.current = false;
    }, 3000);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-twitter-blue" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[500px]">
      <div className="flex justify-between items-center mb-6">
        <h4 className="text-xl text-alpha">Dispute Evidence & Chat</h4>
        {!chatState.isConnected && (
           <span className="text-xs text-red-500 font-medium">Reconnecting...</span>
        )}
      </div>

      <div 
        ref={scrollRef}
        className="flex-1 pb-4 overflow-y-auto custom-scrollbar flex flex-col gap-4 mb-4 pr-2"
      >
        {messages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-4">
            <div className="h-12 w-12 rounded-full bg-[#EAECF0] dark:bg-[#2D2F34] flex items-center justify-center mb-4">
              <span className="text-xl">💬</span>
            </div>
            <h3 className="text-alpha font-medium mb-1">No messages yet</h3>
            <p className="text-beta text-sm max-w-[250px]">
              You can start the conversation and communicate directly with the participants.
            </p>
          </div>
        ) : (
          messages.map((msg: any) => {
            const isMe = msg.userId === currentUser?.id;
            const isSystem = !msg.userId;
            const isAdmin = msg.user?.roles?.some((role: any) => {
              const name = typeof role === 'string' ? role : role.name;
              return name !== 'user';
            });

            if (isSystem) {
              return (
                <div key={msg.id} className="flex justify-center my-2">
                  <span className="text-xs text-beta italic bg-[#F9FAFB] dark:bg-[#1D1F23] px-3 py-1 rounded-full border border-[#EAECF0] dark:border-[#2D2F34]">
                    {msg.message}
                  </span>
                </div>
              );
            }

            return (
              <div 
                key={msg.id} 
                className={cn(
                  "flex items-end gap-2 max-w-[85%]",
                  isMe ? "self-end flex-row-reverse" : "self-start"
                )}
              >
                {!isMe && (
                  <Avatar className="h-8 w-8 border border-[#EAECF0] dark:border-[#2D2F34] shrink-0">
                    <AvatarImage src={msg.user?.image || ""} />
                    <AvatarFallback className="bg-[#F9FAFB] dark:bg-[#0D0E10] text-[10px] font-bold text-[#FDC602]">
                      {msg.user?.username?.substring(0, 2).toUpperCase() || "U"}
                    </AvatarFallback>
                  </Avatar>
                )}
                
                <div className={cn(
                  "flex flex-col",
                  isMe ? "items-end" : "items-start"
                )}>
                  {!isMe && (
                    <div className="flex items-center gap-2 mb-1 ml-1">
                      <span className="text-[10px] font-medium text-beta">
                        {isAdmin ? "Admin" : (msg.user?.username || "Participant")}
                      </span>
                      {isAdmin && (
                        <span className="bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 text-[9px] px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider">
                          Official
                        </span>
                      )}
                    </div>
                  )}
                  
                  <div className={cn(
                    "px-4 py-2.5 rounded-2xl relative",
                    isMe 
                      ? "bg-twitter-blue text-white rounded-br-sm" 
                      : "bg-[#F2F4F7] dark:bg-[#2D2F34] text-alpha rounded-bl-sm"
                  )}>
                    <p className="text-sm wrap-break-word whitespace-pre-wrap leading-relaxed">
                      {msg.message}
                    </p>
                    
                    {msg.evidence && msg.evidence.length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-3">
                        {msg.evidence.map((url: string, i: number) => {
                          const isVideo = url.match(/\.(mp4|mov|webm)$/i);
                          return (
                            <div 
                              key={i}
                              onClick={() => setSelectedImage(url)}
                              className="w-20 h-16 rounded-md overflow-hidden cursor-pointer border border-black/10 dark:border-white/10 hover:opacity-90 transition-opacity relative flex items-center justify-center bg-black"
                            >
                              {isVideo ? (
                                <>
                                  <video src={url} className="w-full h-full object-cover opacity-50" />
                                  <div className="absolute inset-0 flex items-center justify-center">
                                    <div className="w-6 h-6 rounded-full bg-white/30 flex items-center justify-center">
                                      <div className="w-0 h-0 border-t-[4px] border-t-transparent border-l-[6px] border-l-white border-b-[4px] border-b-transparent ml-0.5" />
                                    </div>
                                  </div>
                                </>
                              ) : (
                                <img src={url} alt="Evidence" className="w-full h-full object-cover" />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  
                  <span className="text-[9px] text-beta mt-1 font-medium px-1">
                    {format(new Date(msg.createdAt), "h:mm a")}
                  </span>
                </div>
              </div>
            );
          })
        )}
        
        {chatState.typingUser && (
          <div className='flex items-center justify-center w-full'>
            <div className="flex items-center gap-2 text-beta text-xs italic self-start ml-12 bg-transparent py-1 animate-pulse">
              <span className="h-1.5 w-1.5 bg-beta rounded-full"></span>
              <span className="h-1.5 w-1.5 bg-beta rounded-full animation-delay-75"></span>
              <span className="h-1.5 w-1.5 bg-beta rounded-full animation-delay-150"></span>
              <span className="ml-1">
                {chatState.typingUser?.roles?.some((r: any) => (typeof r === 'string' ? r : r.name) !== 'user') 
                  ? "Admin is typing..." 
                  : `${chatState.typingUser?.username} is typing...`}
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 pt-4 border-t border-[#F2F4F7] dark:border-[#2D2F34] bg-white dark:bg-[#1D1F23]">
        {disputeDetail?.settled ? (
          <div className="bg-[#F0FDF4] dark:bg-[#064E3B]/20 border border-[#86EFAC] dark:border-[#065F46]/30 px-4 py-3 rounded-xl flex items-center justify-center gap-2 mb-2">
            <span className="text-xl">✅</span>
            <span className="text-sm font-semibold text-[#166534] dark:text-[#34D399]">This dispute has been resolved</span>
          </div>
        ) : (
          <>
            {previewUrls.length > 0 && (
              <div className="flex flex-wrap gap-2 px-1">
                {previewUrls.map((url, index) => {
                  const file = pendingFiles[index];
                  const isVideo = file?.type.startsWith('video/');
                  return (
                    <div key={index} className="relative group w-16 h-16 bg-black rounded-md overflow-hidden border border-[#EAECF0] dark:border-[#2D2F34] flex items-center justify-center">
                      {isVideo ? (
                        <>
                          <video src={url} className="w-full h-full object-cover opacity-50" />
                          <div className="absolute inset-0 flex items-center justify-center">
                            <div className="w-5 h-5 rounded-full bg-white/30 flex items-center justify-center">
                              <div className="w-0 h-0 border-t-[3px] border-t-transparent border-l-[5px] border-l-white border-b-[3px] border-b-transparent ml-0.5" />
                            </div>
                          </div>
                        </>
                      ) : (
                        <img 
                          src={url} 
                          alt="Pending" 
                          className="w-full h-full object-cover" 
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => removePendingImage(index)}
                        className="absolute -top-1.5 -right-1.5 bg-red-500 text-white rounded-full p-0.5 shadow-sm opacity-0 group-hover:opacity-100 transition-opacity z-10"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex items-end gap-3">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="image/*,video/mp4,video/quicktime,video/webm"
                multiple
                className="hidden"
              />
              <Button 
                variant="outline" 
                size="icon" 
                className="h-11 w-11 rounded-full shrink-0 border-[#EAECF0] dark:border-[#2D2F34] text-beta hover:text-alpha"
                type="button"
                disabled={isSending}
                onClick={handleFileClick}
              >
                <Plus className="h-5 w-5" />
              </Button>
              <div className="flex-1 relative">
                <Textarea 
                  value={messageText}
                  onChange={handleTextChange}
                  onKeyDown={handleKeyDown}
                  placeholder="Type a message..."
                  className="min-h-[44px] max-h-[120px] rounded-2xl py-3 px-4 resize-none border-[#EAECF0] dark:border-[#2D2F34] bg-[#F9FAFB] dark:bg-[#0D0E10] text-sm pr-12 custom-scrollbar shadow-sm focus-visible:ring-1 focus-visible:ring-twitter-blue/50"
                  rows={1}
                />
                <Button 
                  onClick={handleSend}
                  disabled={(!messageText.trim() && pendingFiles.length === 0) || isSending}
                  size="icon"
                  className="absolute right-1.5 bottom-1.5 h-8 w-8 rounded-full bg-twitter-blue text-white hover:bg-twitter-blue/90 transition-transform shadow-md disabled:bg-gray-300 dark:disabled:bg-gray-700"
                >
                  {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-3.5 w-3.5 -ml-0.5" />}
                </Button>
              </div>
            </div>
          </>
        )}
      </div>

      {selectedImage && (
        <div 
          className="fixed inset-0 z-100 bg-black/90 flex items-center justify-center"
          onClick={() => setSelectedImage(null)}
        >
          <Button 
            variant="ghost" 
            className="absolute top-4 right-4 text-white hover:bg-white/20 rounded-full h-10 w-10 p-0 z-50"
            onClick={() => setSelectedImage(null)}
          >
            ✕
          </Button>
          {selectedImage.match(/\.(mp4|mov|webm)$/i) ? (
            <video 
              src={selectedImage} 
              controls
              autoPlay
              className="max-w-[90vw] max-h-[90vh] rounded-md"
              onClick={e => e.stopPropagation()}
            />
          ) : (
            <img 
              src={selectedImage} 
              alt="Evidence full size" 
              className="max-w-[90vw] max-h-[90vh] object-contain rounded-md"
              onClick={e => e.stopPropagation()}
            />
          )}
        </div>
      )}
    </div>
  );
}
