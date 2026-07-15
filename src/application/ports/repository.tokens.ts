/**
 * DI tokens for repository interfaces — keeps NestJS providers decoupled
 * from concrete Postgres implementations (Dependency Inversion Principle).
 */
export const DOCUMENT_REPOSITORY = Symbol('DOCUMENT_REPOSITORY');
export const DOCUMENT_CHUNK_REPOSITORY = Symbol('DOCUMENT_CHUNK_REPOSITORY');
export const CONVERSATION_REPOSITORY = Symbol('CONVERSATION_REPOSITORY');
export const TOKEN_USAGE_REPOSITORY = Symbol('TOKEN_USAGE_REPOSITORY');
