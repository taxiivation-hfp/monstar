import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { IUser } from '@features/users/user.schema';
import { UserService } from '@features/users/user.service';
import { environment } from 'environments/environment';
import { initializeAuth } from './app.config';

const user = { _id: 'u1', email: 'a@student.monash.edu' } as IUser;

describe('initializeAuth', () => {
  const url = `${environment.apiV2Url}/users/validate`;
  let service: UserService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(UserService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('gives Angular nothing to wait for before it renders', () => {
    const result: unknown = initializeAuth(service)();

    expect(result).toBeUndefined();
    expect(service.sessionChecked()).toBeFalse();
    httpMock.expectOne(url);
  });

  it('has the user by the time the session counts as checked', () => {
    initializeAuth(service)();
    httpMock.expectOne(url).flush({ message: 'Authenticated', data: user });

    expect(service.sessionChecked()).toBeTrue();
    expect(service.currentUserValue).toEqual(user);
  });

  it('counts a failed check as checked', () => {
    initializeAuth(service)();
    httpMock.expectOne(url).error(new ProgressEvent('error'));

    expect(service.sessionChecked()).toBeTrue();
    expect(service.currentUserValue).toBeNull();
  });
});
