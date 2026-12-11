declare class QRCode {
  constructor(typeNumber: number, errorCorrectLevel: number);
  addData(value:string): void;
  make():void;
  getModuleCount():number;
  isDark(row:number,col:number):boolean;
}
export default QRCode;
