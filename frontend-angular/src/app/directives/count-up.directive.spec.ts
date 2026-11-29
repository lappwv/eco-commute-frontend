import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CountUpDirective } from './count-up.directive';

@Component({
  standalone: true,
  imports: [CountUpDirective],
  template: `<span [appCountUp]="val" [decimals]="decimals"></span>`,
})
class TestHostComponent {
  val: number | null | undefined = 0;
  decimals = 0;
}

describe('CountUpDirective', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let host: TestHostComponent;

  beforeEach(() => {
    spyOn(window, 'matchMedia').and.returnValue({ matches: true } as MediaQueryList);
    TestBed.configureTestingModule({ imports: [TestHostComponent] });
    fixture = TestBed.createComponent(TestHostComponent);
    host = fixture.componentInstance;
  });

  it('formatea inmediatamente el valor con decimales cuando prefers-reduced-motion está activo', () => {
    host.val = 1234.5;
    host.decimals = 2;
    fixture.detectChanges();

    const span: HTMLElement = fixture.nativeElement.querySelector('span');
    expect(span.textContent?.trim()).toBe('1,234.50');
  });

  it('usa 0 cuando recibe null o undefined', () => {
    host.val = null;
    host.decimals = 0;
    fixture.detectChanges();

    const span: HTMLElement = fixture.nativeElement.querySelector('span');
    expect(span.textContent?.trim()).toBe('0');
  });
});
