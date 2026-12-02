/** Erreur « métier » : action invalide, message destiné à être affiché au joueur. */
export class GameError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GameError';
  }
}
