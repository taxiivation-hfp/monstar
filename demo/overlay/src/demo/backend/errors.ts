import { Fail } from '../router';

export class Error400BadRequest extends Fail {
  constructor(message: string) {
    super(400, message);
  }
}

export class Error413PayloadTooLarge extends Fail {
  constructor(message: string) {
    super(413, message);
  }
}
