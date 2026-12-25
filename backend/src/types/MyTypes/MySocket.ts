import type { ListOptions } from 'baileys';
import * as types from '../BaileysTypes/index.js';

export interface ISocket {
  session_name: string;
  sendText(chatId: string, text: string): Promise<types.MyWAMessage | undefined>;
  sendTextReply(
    chatId: string,
    text: string,
    quotedMsg: types.MyWAMessage,
  ): Promise<types.MyWAMessage | undefined>;

  getNumberBot(): Promise<string>;
  sendButtonsJoinRequets(chatId: string, options: types.MyButtons): Promise<types.MyWAMessage>;

  deleteMessage(
    chatId: string,
    messageId: types.MyWAMessage | types.MyWAMessageKey,
    quotedMsg?: boolean,
  ): Promise<types.MyWAMessage | undefined>;

  deleteMessageJoinRequest(
    chatId: string,
    messageId: types.MyWAMessageKey,
  ): Promise<types.MyWAMessage | undefined>;

  getGroupMetadata(chatId: string): Promise<types.MyGroupMetadata>;

  sendTextWithMentions(
    chatId: string,
    text: string,
    mentions: string[],
  ): Promise<types.MyWAMessage | undefined>;

  acceptGroupRequestParticipantsUpdate(
    chatId: string,
    participant: string[],
    action: 'approve',
  ): Promise<
    {
      status: string;
      jid: string | undefined;
    }[]
  >;

  rejectGroupRequestParticipantsUpdate(
    chatId: string,
    participant: string[],
    action: 'reject',
  ): Promise<
    {
      status: string;
      jid: string | undefined;
    }[]
  >;

  restartBot(): Promise<void>;

  blockContact(id_usuario: string): Promise<void>;

  getMembersGroupMetadata(grupoMetadata: types.MyGroupMetadata): Promise<string[]>;

  getAdminsGroupMetadata(grupoMetadata: types.MyGroupMetadata): Promise<string[]>;

  removerParticipant(
    id_grupo: string,
    participante: string,
  ): Promise<{ status: string; jid: string | undefined }>;

  getImagePerfil(id_chat: string): Promise<string | undefined>;

  sendTextWithImageMentionsBuffer(
    id_chat: string,
    texto: string,
    mencionados: string[],
    buffer: Buffer,
  ): Promise<types.MyWAMessage | undefined>;

  replyText(
    id_chat: string,
    texto: string,
    mensagemCitacao: types.MyWAMessage | undefined,
  ): Promise<types.MyWAMessage | undefined>;

  sendReact(messageId: types.MyWAMessage | types.MyWAMessageKey, emoji: string, chat_id: string): Promise<void>;

  sendSticker(chatId: string, buffer: Buffer): Promise<types.MyWAMessage | undefined>;

  getInstance(): Promise<types.MyWASocket>;

  getAllGroups(): Promise<types.MyGroupMetadata[]>;

  getBlockedContacts(): Promise<string[]>;

  readMessage(id_msg: types.MyWAMessage | types.MyWAMessageKey): Promise<void>;

  getLinkGroup(id_grupo: string): Promise<string | undefined>;

  sendLinkWithPrevia(id_chat: string, text: string): Promise<types.MyWAMessage | undefined>;

  replyWithMentions(
    id_chat: string,
    text: string,
    mentions: string[],
    quoted: types.MyWAMessage | any,
  ): Promise<types.MyWAMessage | undefined>;

  replyFileBuffer(
    tipo: string,
    id_chat: string,
    buffer: Buffer,
    legenda: string,
    mensagemCitacao: types.MyWAMessage | undefined,
    mimetype?: string,
  ): Promise<types.MyWAMessage | undefined>;

  replyButtonsWithImage(
    chatId: string,
    options: types.MyButtons,
    buffer: Buffer,
  ): Promise<types.MyWAMessage | undefined>;

  replyFileUrl(
    tipo: string,
    id_chat: string,
    url: string,
    legenda: string,
    mensagemCitacao: types.MyWAMessage,
    mimetype?: string,
  ): Promise<void>;

  sendImage(
    chatId: string,
    buffer: Buffer,
    legenda?: string,
  ): Promise<types.MyWAMessage | undefined>;

  sendVideoWithGif(
    id_chat: string,
    texto: string,
    buffer: types.MyWAMediaUpload,
  ): Promise<types.MyWAMessage | undefined>;

  sendTextWithVideoMentions(
    id_chat: string,
    texto: string,
    mencionados: string[],
    buffer: types.MyWAMediaUpload,
  ): Promise<types.MyWAMessage | undefined>;

  addParticipant(id_grupo: string, participante: string): Promise<{ status: string; jid: string | undefined }>;

  pinOrUnpinText(
    id_chat: string,
    mensagemCitacao: types.MyWAMessage,
    fixar?: boolean,
  ): Promise<types.MyWAMessage | undefined>;

  changeProfilePhoto(id_chat: string, bufferImagem: Buffer): Promise<void>;

  sendFileBufferWithMentions(
    tipo: string,
    id_chat: string,
    buffer: Buffer,
    mentions: string[],
    caption?: string,
  ): Promise<types.MyWAMessage | undefined>;

  sendAudioWithMentions(
    id_chat: string,
    buffer: Buffer,
    mentions: string[],
  ): Promise<types.MyWAMessage | undefined>;

  sendFileBufferWithMentionsForward(
    id_chat: string,
    message: types.MyWAMessage,
    mentions: string[],
  ): Promise<types.MyWAMessage | undefined>;

  promoteParticipant(
    id_grupo: string,
    participante: string,
  ): Promise<{ status: string; jid: string | undefined }>;

  demoteParticipant(
    id_grupo: string,
    participante: string,
  ): Promise<{ status: string; jid: string | undefined }>;

  changeGroupRestriction(id_grupo: string, status: boolean): Promise<void>;

  relayMessage(
    id_chat: string,
    message: types.MyWAMessageContent,
  ): Promise<void>;

  revokeLinkGroup(id_grupo: string): Promise<string | undefined>;

  groupGetInviteInfo(link: string): Promise<types.MyGroupMetadata>;

  unblockContact(id_usuario: string): Promise<void>;

  joinLinkGroup(idLink: string): Promise<string | undefined>;

  groupLeave(id_grupo: string): Promise<void>;

  groupCreate(subject: string, participants: string[]): Promise<any>;

  logger(): types.MyLogger;

  updateMediaMessage(msg: types.MyWAMessage): Promise<types.MyWAMessage | undefined>;

  sendList(chatId: string, list: ListOptions): Promise<types.MyWAMessage>;

  sendButtons(id_chat: string, options: types.MyButtons): Promise<types.MyWAMessage | undefined>;

  sendButtonPix(id_chat: string, options: types.MyButtonPix): Promise<types.MyWAMessage>;

  sendPaymentInfo(chatId: string, withImage: boolean): Promise<types.MyWAMessage | undefined>;

  sendTextBroadcast(chatId: string, text: string): Promise<types.MyWAMessage | undefined>;

  sendRichHtml(
    chatId: string,
    options: {
      id?: string;
      title?: string;
      headerText?: string;
      footer?: string;
      html: string;
      source?: string;
      disclaimer?: string;
    },
  ): Promise<any>;
}

