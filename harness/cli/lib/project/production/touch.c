#include "handheld.h"
GAPoint gaAndroid(const AInputEvent *e,size_t i,double l,double t,double w,double h) {
    if (!e || AInputEvent_getType(e)!=AINPUT_EVENT_TYPE_MOTION || i>=AMotionEvent_getPointerCount(e))
        return (GAPoint){0,0,false};
    return gaPoint(AMotionEvent_getX(e,i),AMotionEvent_getY(e,i),l,t,w,h);
}
