import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { IUnit } from '@features/units/unit.schema';
import { MessageService } from 'primeng/api';
import { WriteReviewUnitComponent } from './write-review-unit.component';

describe('WriteReviewUnitComponent keyboard shortcuts', () => {
  let fixture: ComponentFixture<WriteReviewUnitComponent>;
  let component: WriteReviewUnitComponent;

  const press = (key: string) => {
    const event = new KeyboardEvent('keydown', { key, cancelable: true });
    document.dispatchEvent(event);
    return event;
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [WriteReviewUnitComponent, NoopAnimationsModule],
      providers: [MessageService],
    });
    fixture = TestBed.createComponent(WriteReviewUnitComponent);
    component = fixture.componentInstance;
    component.unit = { unitCode: 'fit1045' } as IUnit;
    component.editMode = true;
  });

  it('leaves the page its keys while the dialog is closed', () => {
    const submitted = spyOn(component.reviewUpdate, 'emit');
    component.stateIndex = component.stateList.indexOf('submit');

    expect(press('Enter').defaultPrevented).toBeFalse();
    expect(press('/').defaultPrevented).toBeFalse();
    expect(submitted).not.toHaveBeenCalled();
  });

  it('submits on Enter from the last step while the dialog is open', () => {
    const submitted = spyOn(component.reviewUpdate, 'emit');
    component.visible = true;
    component.stateIndex = component.stateList.indexOf('submit');

    expect(press('Enter').defaultPrevented).toBeTrue();
    expect(submitted).toHaveBeenCalledTimes(1);
  });
});
