--
-- PostgreSQL database dump
--

\restrict eZBob6r3p0GBbqaexpyW25mtDIS5AeHfIPIH57UmK3PaMcJOqyJhT1nr7syd6rW

-- Dumped from database version 17.11
-- Dumped by pg_dump version 17.11

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: drizzle; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA drizzle;


--
-- Name: campaign_dm_mode; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.campaign_dm_mode AS ENUM (
    'automated',
    'human',
    'assisted'
);


--
-- Name: campaign_experience; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.campaign_experience AS ENUM (
    'encounter',
    'adventure'
);


--
-- Name: campaign_membership_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.campaign_membership_status AS ENUM (
    'active',
    'left',
    'removed'
);


--
-- Name: campaign_mode; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.campaign_mode AS ENUM (
    'solo',
    'multiplayer'
);


--
-- Name: campaign_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.campaign_status AS ENUM (
    'active',
    'paused',
    'completed',
    'archived'
);


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: __drizzle_migrations; Type: TABLE; Schema: drizzle; Owner: -
--

CREATE TABLE drizzle.__drizzle_migrations (
    id integer NOT NULL,
    hash text NOT NULL,
    created_at bigint
);


--
-- Name: __drizzle_migrations_id_seq; Type: SEQUENCE; Schema: drizzle; Owner: -
--

CREATE SEQUENCE drizzle.__drizzle_migrations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: __drizzle_migrations_id_seq; Type: SEQUENCE OWNED BY; Schema: drizzle; Owner: -
--

ALTER SEQUENCE drizzle.__drizzle_migrations_id_seq OWNED BY drizzle.__drizzle_migrations.id;


--
-- Name: accounts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.accounts (
    user_id text NOT NULL,
    type text NOT NULL,
    provider text NOT NULL,
    provider_account_id text NOT NULL,
    refresh_token text,
    access_token text,
    expires_at integer,
    token_type text,
    scope text,
    id_token text,
    session_state text
);


--
-- Name: campaign_characters; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.campaign_characters (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    member_id uuid NOT NULL,
    source_character_id uuid,
    name text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT campaign_characters_name_check CHECK ((length(TRIM(BOTH FROM name)) > 0))
);


--
-- Name: campaign_encounter_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.campaign_encounter_history (
    id uuid NOT NULL,
    campaign_id uuid NOT NULL,
    recorded_by text,
    summary jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: campaign_invitations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.campaign_invitations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    campaign_id uuid NOT NULL,
    created_by text,
    code_hash text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    max_uses integer DEFAULT 1 NOT NULL,
    use_count integer DEFAULT 0 NOT NULL,
    revoked_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT campaign_invitations_uses_check CHECK (((max_uses > 0) AND (use_count >= 0) AND (use_count <= max_uses)))
);


--
-- Name: campaign_members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.campaign_members (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    campaign_id uuid NOT NULL,
    user_id text NOT NULL,
    is_dm boolean DEFAULT false NOT NULL,
    is_player boolean DEFAULT true NOT NULL,
    status public.campaign_membership_status DEFAULT 'active'::public.campaign_membership_status NOT NULL,
    joined_at timestamp with time zone DEFAULT now() NOT NULL,
    left_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: campaign_pokemon; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.campaign_pokemon (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    character_id uuid NOT NULL,
    name text NOT NULL,
    number integer NOT NULL,
    data jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: campaigns; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.campaigns (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id text NOT NULL,
    name text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    play_mode public.campaign_mode DEFAULT 'solo'::public.campaign_mode NOT NULL,
    experience_type public.campaign_experience DEFAULT 'encounter'::public.campaign_experience NOT NULL,
    dm_mode public.campaign_dm_mode DEFAULT 'automated'::public.campaign_dm_mode NOT NULL,
    status public.campaign_status DEFAULT 'active'::public.campaign_status NOT NULL,
    settings jsonb NOT NULL,
    started_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT campaigns_name_check CHECK ((length(TRIM(BOTH FROM name)) > 0)),
    CONSTRAINT campaigns_solo_dm_check CHECK (((play_mode <> 'solo'::public.campaign_mode) OR (dm_mode = 'automated'::public.campaign_dm_mode)))
);


--
-- Name: characters; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.characters (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id text NOT NULL,
    name text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: pokemon; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pokemon (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    character_id uuid NOT NULL,
    name text NOT NULL,
    number integer NOT NULL,
    data jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sessions (
    session_token text NOT NULL,
    user_id text NOT NULL,
    expires timestamp without time zone NOT NULL
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id text NOT NULL,
    name text,
    email text,
    email_verified timestamp without time zone,
    image text
);


--
-- Name: verification_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.verification_tokens (
    identifier text NOT NULL,
    token text NOT NULL,
    expires timestamp without time zone NOT NULL
);


--
-- Name: __drizzle_migrations id; Type: DEFAULT; Schema: drizzle; Owner: -
--

ALTER TABLE ONLY drizzle.__drizzle_migrations ALTER COLUMN id SET DEFAULT nextval('drizzle.__drizzle_migrations_id_seq'::regclass);


--
-- Name: __drizzle_migrations __drizzle_migrations_pkey; Type: CONSTRAINT; Schema: drizzle; Owner: -
--

ALTER TABLE ONLY drizzle.__drizzle_migrations
    ADD CONSTRAINT __drizzle_migrations_pkey PRIMARY KEY (id);


--
-- Name: accounts accounts_provider_provider_account_id_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT accounts_provider_provider_account_id_pk PRIMARY KEY (provider, provider_account_id);


--
-- Name: campaign_characters campaign_characters_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_characters
    ADD CONSTRAINT campaign_characters_pkey PRIMARY KEY (id);


--
-- Name: campaign_encounter_history campaign_encounter_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_encounter_history
    ADD CONSTRAINT campaign_encounter_history_pkey PRIMARY KEY (id);


--
-- Name: campaign_invitations campaign_invitations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_invitations
    ADD CONSTRAINT campaign_invitations_pkey PRIMARY KEY (id);


--
-- Name: campaign_members campaign_members_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_members
    ADD CONSTRAINT campaign_members_pkey PRIMARY KEY (id);


--
-- Name: campaign_pokemon campaign_pokemon_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_pokemon
    ADD CONSTRAINT campaign_pokemon_pkey PRIMARY KEY (id);


--
-- Name: campaigns campaigns_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaigns
    ADD CONSTRAINT campaigns_pkey PRIMARY KEY (id);


--
-- Name: characters characters_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.characters
    ADD CONSTRAINT characters_pkey PRIMARY KEY (id);


--
-- Name: pokemon pokemon_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pokemon
    ADD CONSTRAINT pokemon_pkey PRIMARY KEY (id);


--
-- Name: sessions sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (session_token);


--
-- Name: users users_email_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_unique UNIQUE (email);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: verification_tokens verification_tokens_identifier_token_pk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.verification_tokens
    ADD CONSTRAINT verification_tokens_identifier_token_pk PRIMARY KEY (identifier, token);


--
-- Name: campaign_characters_member_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX campaign_characters_member_idx ON public.campaign_characters USING btree (member_id);


--
-- Name: campaign_encounter_history_campaign_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX campaign_encounter_history_campaign_idx ON public.campaign_encounter_history USING btree (campaign_id, created_at);


--
-- Name: campaign_invitations_campaign_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX campaign_invitations_campaign_idx ON public.campaign_invitations USING btree (campaign_id);


--
-- Name: campaign_invitations_code_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX campaign_invitations_code_idx ON public.campaign_invitations USING btree (code_hash);


--
-- Name: campaign_members_campaign_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX campaign_members_campaign_user_idx ON public.campaign_members USING btree (campaign_id, user_id);


--
-- Name: campaign_members_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX campaign_members_user_idx ON public.campaign_members USING btree (user_id);


--
-- Name: campaign_pokemon_character_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX campaign_pokemon_character_idx ON public.campaign_pokemon USING btree (character_id);


--
-- Name: campaigns_owner_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX campaigns_owner_idx ON public.campaigns USING btree (owner_id);


--
-- Name: characters_user_name_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX characters_user_name_idx ON public.characters USING btree (user_id, name);


--
-- Name: pokemon_character_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX pokemon_character_id_idx ON public.pokemon USING btree (character_id);


--
-- Name: accounts accounts_user_id_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT accounts_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: campaign_characters campaign_characters_member_id_campaign_members_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_characters
    ADD CONSTRAINT campaign_characters_member_id_campaign_members_id_fk FOREIGN KEY (member_id) REFERENCES public.campaign_members(id) ON DELETE CASCADE;


--
-- Name: campaign_characters campaign_characters_source_character_id_characters_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_characters
    ADD CONSTRAINT campaign_characters_source_character_id_characters_id_fk FOREIGN KEY (source_character_id) REFERENCES public.characters(id) ON DELETE SET NULL;


--
-- Name: campaign_encounter_history campaign_encounter_history_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_encounter_history
    ADD CONSTRAINT campaign_encounter_history_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;


--
-- Name: campaign_encounter_history campaign_encounter_history_recorded_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_encounter_history
    ADD CONSTRAINT campaign_encounter_history_recorded_by_fkey FOREIGN KEY (recorded_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: campaign_invitations campaign_invitations_campaign_id_campaigns_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_invitations
    ADD CONSTRAINT campaign_invitations_campaign_id_campaigns_id_fk FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;


--
-- Name: campaign_invitations campaign_invitations_created_by_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_invitations
    ADD CONSTRAINT campaign_invitations_created_by_users_id_fk FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: campaign_members campaign_members_campaign_id_campaigns_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_members
    ADD CONSTRAINT campaign_members_campaign_id_campaigns_id_fk FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;


--
-- Name: campaign_members campaign_members_user_id_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_members
    ADD CONSTRAINT campaign_members_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: campaign_pokemon campaign_pokemon_character_id_campaign_characters_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_pokemon
    ADD CONSTRAINT campaign_pokemon_character_id_campaign_characters_id_fk FOREIGN KEY (character_id) REFERENCES public.campaign_characters(id) ON DELETE CASCADE;


--
-- Name: campaigns campaigns_owner_id_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaigns
    ADD CONSTRAINT campaigns_owner_id_users_id_fk FOREIGN KEY (owner_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: characters characters_user_id_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.characters
    ADD CONSTRAINT characters_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: pokemon pokemon_character_id_characters_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pokemon
    ADD CONSTRAINT pokemon_character_id_characters_id_fk FOREIGN KEY (character_id) REFERENCES public.characters(id) ON DELETE CASCADE;


--
-- Name: sessions sessions_user_id_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict eZBob6r3p0GBbqaexpyW25mtDIS5AeHfIPIH57UmK3PaMcJOqyJhT1nr7syd6rW

