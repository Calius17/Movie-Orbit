export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Role = 'user' | 'moderator' | 'admin';
export type PlanTier = 'free' | 'ad_free';
export type DatabasePlan = 'free' | 'adfree';

export type SessionProfile = {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  plan: PlanTier;
};

type ProfileRow = {
  id: string;
  email: string | null;
  display_name: string | null;
  role: Role;
  plan: DatabasePlan;
  created_at: string;
};

type ProfileInsert = {
  id: string;
  email?: string | null;
  display_name?: string | null;
  role?: Role;
  plan?: DatabasePlan;
  created_at?: string;
};

type ProfileUpdate = {
  id?: string;
  email?: string | null;
  display_name?: string | null;
  role?: Role;
  plan?: DatabasePlan;
  created_at?: string;
};

type WatchlistItemRow = {
  id: string;
  user_id: string;
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  genres: Json;
  runtime_minutes: number | null;
  status: 'plan' | 'watching' | 'watched';
  notes: string | null;
  watched_at: string | null;
  added_at: string;
  updated_at: string;
};

type WatchlistItemInsert = {
  id?: string;
  user_id?: string;
  tmdb_id: number;
  title: string;
  poster_path?: string | null;
  genres?: Json;
  runtime_minutes?: number | null;
  status?: 'plan' | 'watching' | 'watched';
  notes?: string | null;
  watched_at?: string | null;
  added_at?: string;
  updated_at?: string;
};

type WatchlistItemUpdate = Partial<WatchlistItemInsert>;

type ReviewRow = {
  id: string;
  user_id: string;
  author_name: string | null;
  tmdb_id: number;
  title: string | null;
  rating: number;
  body: string | null;
  is_hidden: boolean;
  created_at: string;
  updated_at: string;
};

type ReviewInsert = {
  id?: string;
  user_id?: string;
  author_name?: string | null;
  tmdb_id: number;
  title?: string | null;
  rating: number;
  body?: string | null;
  is_hidden?: boolean;
  created_at?: string;
  updated_at?: string;
};

type ReviewUpdate = Partial<ReviewInsert>;

type WatchRoomRow = {
  id: string;
  code: string;
  name: string;
  host_id: string;
  status: 'open' | 'closed';
  created_at: string;
};

type WatchRoomInsert = {
  id?: string;
  code: string;
  name: string;
  host_id?: string;
  status?: 'open' | 'closed';
  created_at?: string;
};

type WatchRoomUpdate = Partial<WatchRoomInsert>;

type RoomMemberRow = {
  room_id: string;
  user_id: string;
  display_name: string | null;
  joined_at: string;
};

type RoomMemberInsert = {
  room_id: string;
  user_id: string;
  display_name?: string | null;
  joined_at?: string;
};

type RoomMemberUpdate = Partial<RoomMemberInsert>;

type RoomNominationRow = {
  id: string;
  room_id: string;
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  nominated_by: string;
  created_at: string;
};

type RoomNominationInsert = {
  id?: string;
  room_id: string;
  tmdb_id: number;
  title: string;
  poster_path?: string | null;
  nominated_by?: string;
  created_at?: string;
};

type RoomNominationUpdate = Partial<RoomNominationInsert>;

type RoomVoteRow = {
  room_id: string;
  user_id: string;
  nomination_id: string;
  created_at: string;
};

type RoomVoteInsert = {
  room_id: string;
  user_id?: string;
  nomination_id: string;
  created_at?: string;
};

type RoomVoteUpdate = Partial<RoomVoteInsert>;

export type Profile = ProfileRow;

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: ProfileInsert;
        Update: ProfileUpdate;
        Relationships: [];
      };
      watchlist_items: {
        Row: WatchlistItemRow;
        Insert: WatchlistItemInsert;
        Update: WatchlistItemUpdate;
        Relationships: [];
      };
      reviews: {
        Row: ReviewRow;
        Insert: ReviewInsert;
        Update: ReviewUpdate;
        Relationships: [];
      };
      watch_rooms: {
        Row: WatchRoomRow;
        Insert: WatchRoomInsert;
        Update: WatchRoomUpdate;
        Relationships: [];
      };
      room_members: {
        Row: RoomMemberRow;
        Insert: RoomMemberInsert;
        Update: RoomMemberUpdate;
        Relationships: [];
      };
      room_nominations: {
        Row: RoomNominationRow;
        Insert: RoomNominationInsert;
        Update: RoomNominationUpdate;
        Relationships: [];
      };
      room_votes: {
        Row: RoomVoteRow;
        Insert: RoomVoteInsert;
        Update: RoomVoteUpdate;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_room_member: { Args: { rid: string }; Returns: boolean };
      is_room_open: { Args: { rid: string }; Returns: boolean };
      set_my_plan: { Args: { new_plan: string }; Returns: undefined };
      set_user_role: {
        Args: { new_role: string; target_id: string };
        Returns: undefined;
      };
      create_room: {
        Args: { room_name: string };
        Returns: WatchRoomRow;
      };
      join_room: {
        Args: { room_code: string };
        Returns: WatchRoomRow;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
